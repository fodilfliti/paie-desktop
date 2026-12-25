import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, ConfirmDialog, Dialog, TextField, Icons, useFlash } from '../../components/ui';
import { queryAll, runSql } from '../../db/client';
import { scheduleAfterMutation } from '../sync';

export type AttendanceTabKind = 'absences' | 'leaves' | 'sick';
export type AttendanceDialogMode = 'add' | 'list';

interface ListRow {
  id: string;
  date_from: string | null;
  date_to: string | null;
  days: number | null;
  note: string | null;
}

export interface AttendanceDialogWorker {
  id: string;
  matricule: string | null;
  last_name_ar: string | null;
  first_name_ar: string | null;
  last_name_fr: string | null;
  first_name_fr: string | null;
}

interface AbsenceDraft {
  date_from: string;
  date_to: string;
  days: number;
  reason: string;
  year: number;
  month: number;
}

interface SickDraft {
  date_from: string;
  date_to: string;
  days: number;
  nature: string;
  code: string;
  details: string;
  year: number;
  month: number;
}

interface LeaveDraft {
  leave_type: string;
  nature: string;
  interim: string;
  date_from: string;
  date_to: string;
  days_taken: number;
  days_remaining: number;
  total_days: number;
  debt_years: number;
  address_abroad: string;
  leave_year: number;
}

function daysBetween(from: string | null, to: string | null): number {
  if (!from || !to) return 0;
  const a = new Date(from);
  const b = new Date(to);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0;
  return Math.max(0, Math.round((b.getTime() - a.getTime()) / 86400000) + 1);
}

function yearMonthFromDate(iso: string | null | undefined): { year: number; month: number } {
  const now = new Date();
  if (!iso || iso.length < 7) {
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  }
  return {
    year: Number(iso.slice(0, 4)) || now.getFullYear(),
    month: Number(iso.slice(5, 7)) || now.getMonth() + 1,
  };
}

function withDates<T extends { date_from: string; date_to: string }>(
  row: T,
  patch: Partial<T>,
): T {
  const next = { ...row, ...patch };
  if (next.date_from && next.date_to && next.date_to < next.date_from) {
    next.date_to = next.date_from;
  }
  return next;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function newAbsence(): AbsenceDraft {
  const d = today();
  const ym = yearMonthFromDate(d);
  return { date_from: d, date_to: d, days: 1, reason: '', ...ym };
}

function newSick(): SickDraft {
  const d = today();
  const ym = yearMonthFromDate(d);
  return { date_from: d, date_to: d, days: 1, nature: '', code: '', details: '', ...ym };
}

function newLeave(remaining: number): LeaveDraft {
  const d = today();
  return {
    leave_type: 'سنوية',
    nature: 'داخل الوطن',
    interim: '',
    date_from: d,
    date_to: d,
    days_taken: 1,
    days_remaining: Math.max(0, remaining - 1),
    total_days: remaining,
    debt_years: 0,
    address_abroad: '',
    leave_year: Number(d.slice(0, 4)),
  };
}

export function WorkerAttendanceDialog({
  open,
  initialKind,
  initialMode = 'add',
  worker,
  canEdit,
  onClose,
}: {
  open: boolean;
  initialKind: AttendanceTabKind;
  initialMode?: AttendanceDialogMode;
  worker: AttendanceDialogWorker | null;
  canEdit: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const kind = initialKind;
  const [view, setView] = useState<AttendanceDialogMode>(initialMode);
  const [rows, setRows] = useState<ListRow[]>([]);
  const [listLoading, setListLoading] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setView(initialMode);
      setEditingId(null);
      setDeleteId(null);
    }
  }, [open, initialMode]);

  async function loadList() {
    if (!worker?.id) return;
    setListLoading(true);
    try {
      const sql =
        kind === 'absences'
          ? `SELECT id, date_from, date_to, days, reason AS note FROM employee_absences
             WHERE employee_id=? AND is_deleted=0
             ORDER BY year DESC, month DESC, date_from DESC, created_at DESC`
          : kind === 'leaves'
            ? `SELECT id, date_from, date_to, days_taken AS days,
                 TRIM(COALESCE(leave_type,'') || ' ' || COALESCE(nature,'')) AS note
               FROM employee_leaves WHERE employee_id=? AND is_deleted=0
               ORDER BY leave_year DESC, date_from DESC, created_at DESC`
            : `SELECT id, date_from, date_to, days,
                 TRIM(COALESCE(nature,'') || ' ' || COALESCE(details,'')) AS note
               FROM employee_sick_leaves WHERE employee_id=? AND is_deleted=0
               ORDER BY year DESC, month DESC, date_from DESC, created_at DESC`;
      setRows(await queryAll<ListRow>(sql, [worker.id]));
    } finally {
      setListLoading(false);
    }
  }

  useEffect(() => {
    if (open && view === 'list') void loadList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, view, kind, worker?.id]);
  const [absence, setAbsence] = useState<AbsenceDraft>(newAbsence);
  const [sick, setSick] = useState<SickDraft>(newSick);
  const [leave, setLeave] = useState<LeaveDraft>(() => newLeave(30));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const { flash } = useFlash();

  useEffect(() => {
    if (!open || !worker?.id || view !== 'add') return;
    setError(null);
    if (editingId) return;
    setAbsence(newAbsence());
    setSick(newSick());
    setLeave(newLeave(30));
    if (kind !== 'leaves') return;
    let cancelled = false;
    void (async () => {
      const latest = await queryAll<{ days_remaining: number | null }>(
        `SELECT days_remaining FROM employee_leaves
         WHERE employee_id=? AND is_deleted=0
         ORDER BY leave_year DESC, date_from DESC, created_at DESC LIMIT 1`,
        [worker.id],
      );
      const remaining = latest[0]?.days_remaining;
      if (!cancelled && remaining != null && remaining > 0) {
        setLeave(newLeave(Number(remaining)));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, worker?.id, kind, view, editingId]);

  function validRange(from: string, to: string, emptyKey: string): boolean {
    if (!from || !to) {
      setError(t(emptyKey));
      return false;
    }
    if (to < from) {
      setError(t('personnel.dateRangeInvalid'));
      return false;
    }
    return true;
  }

  async function startEdit(id: string) {
    if (!canEdit || !worker?.id) return;
    setError(null);
    if (kind === 'absences') {
      const found = await queryAll<{
        date_from: string | null;
        date_to: string | null;
        days: number | null;
        reason: string | null;
        year: number | null;
        month: number | null;
      }>(
        `SELECT date_from, date_to, days, reason, year, month FROM employee_absences
         WHERE id=? AND is_deleted=0 LIMIT 1`,
        [id],
      );
      const row = found[0];
      if (!row) return;
      const from = (row.date_from ?? '').slice(0, 10);
      setAbsence({
        date_from: from,
        date_to: (row.date_to ?? from).slice(0, 10),
        days: Number(row.days) || daysBetween(from, (row.date_to ?? from).slice(0, 10)),
        reason: row.reason ?? '',
        year: Number(row.year) || yearMonthFromDate(from).year,
        month: Number(row.month) || yearMonthFromDate(from).month,
      });
    } else if (kind === 'sick') {
      const found = await queryAll<{
        date_from: string | null;
        date_to: string | null;
        days: number | null;
        nature: string | null;
        code: string | null;
        details: string | null;
        year: number | null;
        month: number | null;
      }>(
        `SELECT date_from, date_to, days, nature, code, details, year, month
         FROM employee_sick_leaves WHERE id=? AND is_deleted=0 LIMIT 1`,
        [id],
      );
      const row = found[0];
      if (!row) return;
      const from = (row.date_from ?? '').slice(0, 10);
      setSick({
        date_from: from,
        date_to: (row.date_to ?? from).slice(0, 10),
        days: Number(row.days) || daysBetween(from, (row.date_to ?? from).slice(0, 10)),
        nature: row.nature ?? '',
        code: row.code ?? '',
        details: row.details ?? '',
        year: Number(row.year) || yearMonthFromDate(from).year,
        month: Number(row.month) || yearMonthFromDate(from).month,
      });
    } else {
      const found = await queryAll<{
        leave_type: string | null;
        nature: string | null;
        interim: string | null;
        date_from: string | null;
        date_to: string | null;
        days_taken: number | null;
        days_remaining: number | null;
        total_days: number | null;
        debt_years: number | null;
        address_abroad: string | null;
        leave_year: number | null;
      }>(
        `SELECT leave_type, nature, interim, date_from, date_to, days_taken, days_remaining,
                total_days, debt_years, address_abroad, leave_year
         FROM employee_leaves WHERE id=? AND is_deleted=0 LIMIT 1`,
        [id],
      );
      const row = found[0];
      if (!row) return;
      const from = (row.date_from ?? '').slice(0, 10);
      setLeave({
        leave_type: row.leave_type ?? '',
        nature: row.nature ?? '',
        interim: row.interim ?? '',
        date_from: from,
        date_to: (row.date_to ?? from).slice(0, 10),
        days_taken: Number(row.days_taken) || 0,
        days_remaining: Number(row.days_remaining) || 0,
        total_days: Number(row.total_days) || 0,
        debt_years: Number(row.debt_years) || 0,
        address_abroad: row.address_abroad ?? '',
        leave_year: Number(row.leave_year) || Number(from.slice(0, 4)) || new Date().getFullYear(),
      });
    }
    setEditingId(id);
    setView('add');
  }

  async function confirmDelete() {
    if (!canEdit || !deleteId) return;
    const iso = new Date().toISOString();
    const table =
      kind === 'absences'
        ? 'employee_absences'
        : kind === 'leaves'
          ? 'employee_leaves'
          : 'employee_sick_leaves';
    try {
      await runSql(`UPDATE ${table} SET is_deleted=1, updated_at=?, is_synced=0 WHERE id=?`, [
        iso,
        deleteId,
      ]);
      scheduleAfterMutation(table, deleteId);
      flash(t('personnel.attendanceDeleted'));
      setDeleteId(null);
      await loadList();
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    }
  }

  async function save() {
    if (!canEdit || !worker?.id || saving) return;
    const iso = new Date().toISOString();
    const rowId = editingId ?? crypto.randomUUID();
    const table =
      kind === 'absences'
        ? 'employee_absences'
        : kind === 'leaves'
          ? 'employee_leaves'
          : 'employee_sick_leaves';
    if (kind === 'absences') {
      if (!validRange(absence.date_from, absence.date_to, 'personnel.absenceNeedDates')) return;
      setSaving(true);
      try {
        if (editingId) {
          await runSql(
            `UPDATE employee_absences SET date_from=?, date_to=?, days=?, reason=?, year=?, month=?,
               updated_at=?, is_synced=0 WHERE id=?`,
            [
              absence.date_from,
              absence.date_to,
              absence.days,
              absence.reason,
              absence.year,
              absence.month,
              iso,
              editingId,
            ],
          );
        } else {
          await runSql(
            `INSERT INTO employee_absences (
               id, employee_id, type_code, date_from, date_to, days, reason, year, month,
               created_at, updated_at, is_deleted, is_synced
             ) VALUES (?,?,?,?,?,?,?,?,?,?,?,0,0)`,
            [
              rowId,
              worker.id,
              '',
              absence.date_from,
              absence.date_to,
              absence.days,
              absence.reason,
              absence.year,
              absence.month,
              iso,
              iso,
            ],
          );
        }
      } catch (e) {
        flash(e instanceof Error ? e.message : String(e), 'error');
        return;
      } finally {
        setSaving(false);
      }
    } else if (kind === 'sick') {
      if (!validRange(sick.date_from, sick.date_to, 'personnel.sickNeedDates')) return;
      setSaving(true);
      try {
        if (editingId) {
          await runSql(
            `UPDATE employee_sick_leaves SET date_from=?, date_to=?, days=?, nature=?, code=?, details=?,
               year=?, month=?, updated_at=?, is_synced=0 WHERE id=?`,
            [
              sick.date_from,
              sick.date_to,
              sick.days,
              sick.nature,
              sick.code,
              sick.details,
              sick.year,
              sick.month,
              iso,
              editingId,
            ],
          );
        } else {
          await runSql(
            `INSERT INTO employee_sick_leaves (
               id, employee_id, date_from, date_to, days, nature, code, details, year, month,
               is_closed, created_at, updated_at, is_deleted, is_synced
             ) VALUES (?,?,?,?,?,?,?,?,?,?,0,?,?,0,0)`,
            [
              rowId,
              worker.id,
              sick.date_from,
              sick.date_to,
              sick.days,
              sick.nature,
              sick.code,
              sick.details,
              sick.year,
              sick.month,
              iso,
              iso,
            ],
          );
        }
      } catch (e) {
        flash(e instanceof Error ? e.message : String(e), 'error');
        return;
      } finally {
        setSaving(false);
      }
    } else {
      if (!validRange(leave.date_from, leave.date_to, 'personnel.leaveNeedDates')) return;
      if (!leave.leave_year) {
        setError(t('personnel.leaveNeedYear'));
        return;
      }
      if (leave.days_taken < 0 || leave.total_days < 0) {
        setError(t('personnel.leaveDaysInvalid'));
        return;
      }
      setSaving(true);
      try {
        if (editingId) {
          await runSql(
            `UPDATE employee_leaves SET leave_type=?, nature=?, interim=?, date_from=?, date_to=?,
               days_taken=?, days_remaining=?, total_days=?, debt_years=?, address_abroad=?, leave_year=?,
               updated_at=?, is_synced=0 WHERE id=?`,
            [
              leave.leave_type,
              leave.nature,
              leave.interim,
              leave.date_from,
              leave.date_to,
              leave.days_taken,
              leave.days_remaining,
              leave.total_days,
              leave.debt_years,
              leave.address_abroad,
              leave.leave_year,
              iso,
              editingId,
            ],
          );
        } else {
          await runSql(
            `INSERT INTO employee_leaves (
               id, employee_id, leave_type, nature, interim, date_from, date_to,
               days_taken, days_remaining, total_days, debt_years, address_abroad, leave_year,
               created_at, updated_at, is_deleted, is_synced
             ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,0)`,
            [
              rowId,
              worker.id,
              leave.leave_type,
              leave.nature,
              leave.interim,
              leave.date_from,
              leave.date_to,
              leave.days_taken,
              leave.days_remaining,
              leave.total_days,
              leave.debt_years,
              leave.address_abroad,
              leave.leave_year,
              iso,
              iso,
            ],
          );
        }
      } catch (e) {
        flash(e instanceof Error ? e.message : String(e), 'error');
        return;
      } finally {
        setSaving(false);
      }
    }
    scheduleAfterMutation(table, rowId);
    flash(
      t(
        editingId
          ? 'personnel.attendanceSaved'
          : kind === 'absences'
            ? 'personnel.absenceAdded'
            : kind === 'sick'
              ? 'personnel.sickAdded'
              : 'personnel.leaveAdded',
      ),
    );
    setEditingId(null);
    if (initialMode === 'list' || editingId) {
      setView('list');
    } else {
      onClose();
    }
  }

  function cancelAdd() {
    setEditingId(null);
    if (initialMode === 'list' || view === 'add') {
      setError(null);
      if (initialMode === 'list' || editingId) {
        setView('list');
        return;
      }
    }
    onClose();
  }

  function patchAbsence(patch: Partial<AbsenceDraft>) {
    setAbsence((prev) => {
      const next = withDates(prev, patch);
      if (patch.date_from !== undefined || patch.date_to !== undefined) {
        next.days = daysBetween(next.date_from, next.date_to);
        Object.assign(next, yearMonthFromDate(next.date_from));
      }
      return next;
    });
  }

  function patchSick(patch: Partial<SickDraft>) {
    setSick((prev) => {
      const next = withDates(prev, patch);
      if (patch.date_from !== undefined || patch.date_to !== undefined) {
        next.days = daysBetween(next.date_from, next.date_to);
        Object.assign(next, yearMonthFromDate(next.date_from));
      }
      return next;
    });
  }

  function patchLeave(patch: Partial<LeaveDraft>) {
    setLeave((prev) => {
      const next = withDates(prev, patch);
      if (patch.date_from !== undefined || patch.date_to !== undefined) {
        next.days_taken = daysBetween(next.date_from, next.date_to);
        if (next.date_from.length >= 4) {
          next.leave_year = Number(next.date_from.slice(0, 4)) || next.leave_year;
        }
      }
      next.days_remaining = Math.max(0, Number(next.total_days) - Number(next.days_taken));
      return next;
    });
  }

  const kindLabel =
    kind === 'absences'
      ? t('personnel.tabAbsences')
      : kind === 'leaves'
        ? t('personnel.tabLeaves')
        : t('personnel.tabSick');
  const workerName = worker
    ? `${worker.last_name_ar ?? ''} ${worker.first_name_ar ?? ''} (${worker.matricule ?? ''})`.trim()
    : '';
  const saveLabel =
    kind === 'absences'
      ? t('personnel.saveAbsence')
      : kind === 'leaves'
        ? t('personnel.saveLeave')
        : t('personnel.saveSick');
  const addLabel =
    kind === 'absences'
      ? t('personnel.quickAddAbsence')
      : kind === 'leaves'
        ? t('personnel.quickAddLeave')
        : t('personnel.quickAddSick');
  const emptyLabel =
    kind === 'absences'
      ? t('personnel.noAbsences')
      : kind === 'leaves'
        ? t('personnel.noLeaves')
        : t('personnel.noSick');
  const noteLabel =
    kind === 'absences'
      ? t('personnel.absenceReason')
      : kind === 'leaves'
        ? t('personnel.leaveType')
        : t('personnel.sickNature');

  return (
    <Dialog
      open={open && !!worker}
      wide
      title={`${kindLabel} — ${workerName}`}
      onClose={onClose}
      footer={
        view === 'list' ? (
          <>
            <Button icon={Icons.cancel} variant="secondary" onClick={onClose}>
              {t('common.close')}
            </Button>
            {canEdit && (
              <Button
                icon={Icons.add}
                variant="primary"
                onClick={() => {
                  setEditingId(null);
                  setView('add');
                }}
              >
                {addLabel}
              </Button>
            )}
          </>
        ) : (
          <>
            <Button
              icon={initialMode === 'list' || editingId ? Icons.back : Icons.cancel}
              variant="secondary"
              onClick={cancelAdd}
            >
              {initialMode === 'list' || editingId ? t('personnel.viewList') : t('common.cancel')}
            </Button>
            {canEdit && (
              <Button icon={Icons.save} variant="primary" disabled={saving} onClick={() => void save()}>
                {saveLabel}
              </Button>
            )}
          </>
        )
      }
    >
      {view === 'list' ? (
        <div className="space-y-2">
          {listLoading && rows.length === 0 ? (
            <p className="text-ink-muted">{t('common.loading')}</p>
          ) : rows.length === 0 ? (
            <p className="text-ink-muted">{emptyLabel}</p>
          ) : (
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-grid-header text-grid-header">
                  <th className="border border-desk px-2 py-1 text-start">#</th>
                  <th className="border border-desk px-2 py-1 text-start">
                    {t('personnel.absenceFrom')}
                  </th>
                  <th className="border border-desk px-2 py-1 text-start">
                    {t('personnel.absenceTo')}
                  </th>
                  <th className="border border-desk px-2 py-1 text-start">
                    {t('personnel.absenceDays')}
                  </th>
                  <th className="border border-desk px-2 py-1 text-start">{noteLabel}</th>
                  {canEdit ? (
                    <th className="border border-desk px-2 py-1 text-start">{t('common.actions')}</th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.id} className="hover:bg-row-hover">
                    <td className="border border-desk px-2 py-1 text-ink-muted">{i + 1}</td>
                    <td className="border border-desk px-2 py-1 font-mono">
                      {(r.date_from ?? '').slice(0, 10)}
                    </td>
                    <td className="border border-desk px-2 py-1 font-mono">
                      {(r.date_to ?? '').slice(0, 10)}
                    </td>
                    <td className="border border-desk px-2 py-1 font-mono">{r.days ?? ''}</td>
                    <td className="border border-desk px-2 py-1">{r.note || '—'}</td>
                    {canEdit ? (
                      <td className="border border-desk px-2 py-1">
                        <div className="flex gap-1">
                          <Button
                            icon={Icons.edit}
                            variant="secondary"
                            onClick={() => void startEdit(r.id)}
                          >
                            {t('common.edit')}
                          </Button>
                          <Button
                            icon={Icons.delete}
                            variant="dangerOutline"
                            onClick={() => setDeleteId(r.id)}
                          >
                            {t('common.delete')}
                          </Button>
                        </div>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : (
      <div className="space-y-2">
        {error && (
          <div className="rounded-sm border border-red-300 bg-red-50 px-2.5 py-1.5 text-xs text-red-700">
            {error}
          </div>
        )}

        {kind === 'absences' && (
          <div className="grid gap-1.5 sm:grid-cols-3">
            <TextField
              label={t('personnel.absenceFrom')}
              type="date"
              disabled={!canEdit}
              value={absence.date_from}
              onChange={(e) => patchAbsence({ date_from: e.target.value })}
            />
            <TextField
              label={t('personnel.absenceTo')}
              type="date"
              disabled={!canEdit}
              value={absence.date_to}
              onChange={(e) => patchAbsence({ date_to: e.target.value })}
            />
            <TextField
              label={t('personnel.absenceDays')}
              type="number"
              disabled={!canEdit}
              value={String(absence.days)}
              onChange={(e) => patchAbsence({ days: Number(e.target.value) || 0 })}
            />
            <TextField
              label={t('personnel.absenceYear')}
              type="number"
              disabled
              value={String(absence.year)}
            />
            <TextField
              label={t('personnel.absenceMonth')}
              type="number"
              disabled
              value={String(absence.month)}
            />
            <TextField
              label={t('personnel.absenceReason')}
              disabled={!canEdit}
              value={absence.reason}
              onChange={(e) => patchAbsence({ reason: e.target.value })}
            />
          </div>
        )}

        {kind === 'leaves' && (
          <div className="grid gap-1.5 sm:grid-cols-3">
            <TextField
              label={t('personnel.leaveType')}
              disabled={!canEdit}
              value={leave.leave_type}
              onChange={(e) => patchLeave({ leave_type: e.target.value })}
            />
            <TextField
              label={t('personnel.leaveNature')}
              disabled={!canEdit}
              value={leave.nature}
              onChange={(e) => patchLeave({ nature: e.target.value })}
            />
            <TextField
              label={t('personnel.leaveInterim')}
              disabled={!canEdit}
              value={leave.interim}
              onChange={(e) => patchLeave({ interim: e.target.value })}
            />
            <TextField
              label={t('personnel.absenceFrom')}
              type="date"
              disabled={!canEdit}
              value={leave.date_from}
              onChange={(e) => patchLeave({ date_from: e.target.value })}
            />
            <TextField
              label={t('personnel.absenceTo')}
              type="date"
              disabled={!canEdit}
              value={leave.date_to}
              onChange={(e) => patchLeave({ date_to: e.target.value })}
            />
            <TextField
              label={t('personnel.leaveYear')}
              type="number"
              disabled={!canEdit}
              value={String(leave.leave_year)}
              onChange={(e) => patchLeave({ leave_year: Number(e.target.value) || 0 })}
            />
            <TextField
              label={t('personnel.leaveTaken')}
              type="number"
              disabled={!canEdit}
              value={String(leave.days_taken)}
              onChange={(e) => patchLeave({ days_taken: Number(e.target.value) || 0 })}
            />
            <TextField
              label={t('personnel.leaveRemaining')}
              type="number"
              disabled
              value={String(leave.days_remaining)}
            />
            <TextField
              label={t('personnel.leaveTotal')}
              type="number"
              disabled={!canEdit}
              value={String(leave.total_days)}
              onChange={(e) => patchLeave({ total_days: Number(e.target.value) || 0 })}
            />
            <TextField
              label={t('personnel.leaveDebt')}
              type="number"
              disabled={!canEdit}
              value={String(leave.debt_years)}
              onChange={(e) => patchLeave({ debt_years: Number(e.target.value) || 0 })}
            />
            <TextField
              label={t('personnel.leaveAddress')}
              className="sm:col-span-2"
              disabled={!canEdit}
              value={leave.address_abroad}
              onChange={(e) => patchLeave({ address_abroad: e.target.value })}
            />
          </div>
        )}

        {kind === 'sick' && (
          <div className="grid gap-1.5 sm:grid-cols-3">
            <TextField
              label={t('personnel.absenceFrom')}
              type="date"
              disabled={!canEdit}
              value={sick.date_from}
              onChange={(e) => patchSick({ date_from: e.target.value })}
            />
            <TextField
              label={t('personnel.absenceTo')}
              type="date"
              disabled={!canEdit}
              value={sick.date_to}
              onChange={(e) => patchSick({ date_to: e.target.value })}
            />
            <TextField
              label={t('personnel.absenceDays')}
              type="number"
              disabled={!canEdit}
              value={String(sick.days)}
              onChange={(e) => patchSick({ days: Number(e.target.value) || 0 })}
            />
            <TextField
              label={t('personnel.absenceYear')}
              type="number"
              disabled
              value={String(sick.year)}
            />
            <TextField
              label={t('personnel.absenceMonth')}
              type="number"
              disabled
              value={String(sick.month)}
            />
            <TextField
              label={t('personnel.sickNature')}
              disabled={!canEdit}
              value={sick.nature}
              onChange={(e) => patchSick({ nature: e.target.value })}
            />
            <TextField
              label={t('personnel.sickCode')}
              disabled={!canEdit}
              value={sick.code}
              onChange={(e) => patchSick({ code: e.target.value })}
            />
            <TextField
              label={t('personnel.sickDetails')}
              className="sm:col-span-2"
              disabled={!canEdit}
              value={sick.details}
              onChange={(e) => patchSick({ details: e.target.value })}
            />
          </div>
        )}
      </div>
      )}
      <ConfirmDialog
        open={!!deleteId}
        title={t('common.delete')}
        message={t('personnel.attendanceDeleteConfirm')}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        danger
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteId(null)}
      />
    </Dialog>
  );
}
