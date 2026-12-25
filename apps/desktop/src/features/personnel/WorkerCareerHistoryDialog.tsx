import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { contractPctFromIep, contractYearsFromIep, isContractEchelon } from '@paie/shared';
import { Button, ConfirmDialog, Dialog, Icons, useFlash } from '../../components/ui';
import { queryAll, runSql } from '../../db/client';
import { pickArFr } from '../../lib/labels';
import { scheduleAfterMutation } from '../sync';
import { CAREER_POSTE_NAME_SQL } from './posteSuperieur';
import type { AttendanceDialogWorker } from './WorkerAttendanceDialog';

interface CareerHistoryRow {
  id: string;
  grade_name_ar: string | null;
  grade_name_fr: string | null;
  poste_name_ar: string | null;
  section: string | null;
  category_no: number | null;
  echelon: number | null;
  base_index: number | null;
  echelon_index: number | null;
  poste_superieur_index: number | null;
  effective_from: string;
  effective_to: string | null;
}

interface DateDraft {
  id: string;
  from: string;
  to: string;
}

function v(val: string | number | null | undefined): string {
  if (val == null || val === '') return '—';
  return String(val);
}

function day(val: string | null | undefined): string {
  return val ? val.slice(0, 10) : '';
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Whole months between two ISO dates (end exclusive of partial month). */
function monthsBetween(from: string, to: string): number {
  const a = new Date(`${from.slice(0, 10)}T00:00:00`);
  const b = new Date(`${to.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime()) || b < a) return 0;
  let m = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
  if (b.getDate() < a.getDate()) m -= 1;
  return Math.max(0, m);
}

export function WorkerCareerHistoryDialog({
  open,
  worker,
  canEdit,
  onClose,
  onUpgrade,
  onEditCurrent,
  onChanged,
}: {
  open: boolean;
  worker: AttendanceDialogWorker | null;
  canEdit?: boolean;
  onClose: () => void;
  onUpgrade?: () => void;
  onEditCurrent?: () => void;
  /** Career rows changed (dates / delete) — parent refreshes and may prompt pay apply. */
  onChanged?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { flash } = useFlash();
  const [rows, setRows] = useState<CareerHistoryRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState<DateDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<CareerHistoryRow | null>(null);

  const load = useCallback(async () => {
    if (!worker?.id) return;
    setLoading(true);
    try {
      setRows(
        await queryAll<CareerHistoryRow>(
          `SELECT c.id, g.name_ar AS grade_name_ar, g.name_fr AS grade_name_fr,
                  ${CAREER_POSTE_NAME_SQL} AS poste_name_ar,
                  c.section, c.category_no, c.echelon, c.base_index, c.echelon_index,
                  c.poste_superieur_index, c.effective_from, c.effective_to
           FROM employee_career c
           LEFT JOIN ref_grade g ON g.id = c.grade_id AND g.is_deleted=0
           WHERE c.employee_id=? AND c.is_deleted=0
           ORDER BY c.effective_from DESC, c.created_at DESC`,
          [worker.id],
        ),
      );
    } finally {
      setLoading(false);
    }
  }, [worker?.id]);

  useEffect(() => {
    if (!open) return;
    setDraft(null);
    void load();
  }, [open, load]);

  function fmtDuration(months: number): string {
    const y = Math.floor(months / 12);
    const m = months % 12;
    return t('personnel.careerDurationYM', { y, m });
  }

  async function saveDates(d: DateDraft) {
    if (!canEdit || saving) return;
    if (!d.from) {
      flash(t('personnel.validationCareer'), 'error');
      return;
    }
    if (d.to && d.to < d.from) {
      flash(t('personnel.validationCareerDates'), 'error');
      return;
    }
    setSaving(true);
    try {
      await runSql(
        `UPDATE employee_career SET effective_from=?, effective_to=?, updated_at=?, is_synced=0 WHERE id=?`,
        [d.from, d.to || null, new Date().toISOString(), d.id],
      );
      scheduleAfterMutation('employee_career', d.id);
      setDraft(null);
      flash(t('personnel.careerSaved'));
      await load();
      onChanged?.();
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function deleteRow(row: CareerHistoryRow) {
    if (!canEdit) return;
    try {
      await runSql(
        `UPDATE employee_career SET is_deleted=1, updated_at=?, is_synced=0 WHERE id=?`,
        [new Date().toISOString(), row.id],
      );
      scheduleAfterMutation('employee_career', row.id);
      setConfirmDelete(null);
      flash(t('personnel.careerDeleted'));
      await load();
      onChanged?.();
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    }
  }

  const workerName = worker
    ? `${worker.last_name_ar ?? ''} ${worker.first_name_ar ?? ''} (${worker.matricule ?? ''})`.trim()
    : '';
  const today = todayIso();
  const current = rows[0] ?? null;
  const oldest = rows.length ? rows[rows.length - 1]! : null;
  const totalMonths = oldest ? monthsBetween(day(oldest.effective_from), today) : 0;

  const th = 'sticky top-0 z-10 whitespace-nowrap border-b border-strong bg-desk-header px-2 py-2 text-start font-bold text-navy';
  const td = 'whitespace-nowrap px-2 py-2 align-middle';

  return (
    <>
      <Dialog
        open={open}
        xl
        title={`${t('personnel.careerHistoryTitle')} — ${workerName}`}
        onClose={onClose}
        footer={
          <>
            {canEdit && onUpgrade && (
              <Button
                icon={Icons.add}
                variant="primary"
                onClick={() => {
                  onClose();
                  onUpgrade();
                }}
              >
                {t('personnel.upgradePost')}
              </Button>
            )}
            <Button variant="secondary" icon={Icons.cancel} onClick={onClose}>
              {t('common.close')}
            </Button>
          </>
        }
      >
        {loading && rows.length === 0 ? (
          <p className="py-10 text-center text-admin-400">{t('common.loading')}</p>
        ) : rows.length === 0 ? (
          <p className="py-10 text-center text-admin-400">{t('personnel.noCareer')}</p>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <SummaryCard label={t('personnel.careerHistoryCount')} value={String(rows.length)} />
              <SummaryCard
                label={t('personnel.currentPost')}
                value={current ? pickArFr(lang, current.grade_name_ar, current.grade_name_fr) : '—'}
              />
              <SummaryCard label={t('personnel.careerFirstDate')} value={day(oldest?.effective_from) || '—'} />
              <SummaryCard label={t('personnel.careerTotalDuration')} value={fmtDuration(totalMonths)} />
            </div>

            <div className="overflow-auto rounded-sm border border-strong">
              <table className="w-full border-collapse text-[12.5px]">
                <thead>
                  <tr>
                    <th className={th}>#</th>
                    <th className={th}>{t('personnel.careerGrade')}</th>
                    <th className={th}>{t('personnel.careerPoste')}</th>
                    <th className={th}>{t('personnel.careerSection')}</th>
                    <th className={`${th} text-center`}>{t('personnel.careerCategory')}</th>
                    <th className={`${th} text-center`}>{t('personnel.careerEchelon')}</th>
                    <th className={`${th} text-center`}>{t('personnel.careerBaseIndex')}</th>
                    <th className={`${th} text-center`}>{t('personnel.careerEchelonIndex')}</th>
                    <th className={`${th} text-center`}>{t('personnel.careerPsIndex')}</th>
                    <th className={`${th} text-center`}>{t('personnel.careerTotalIndex')}</th>
                    <th className={th}>{t('personnel.careerFrom')}</th>
                    <th className={th}>{t('personnel.careerTo')}</th>
                    <th className={th}>{t('personnel.careerDuration')}</th>
                    <th className={th}>{t('personnel.careerStatus')}</th>
                    {canEdit && <th className={th} />}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((c, idx) => {
                    const isCurrent = idx === 0;
                    const ps = c.poste_superieur_index ?? 0;
                    const isContract = isContractEchelon(c.echelon);
                    const total = isContract ? '—' : (c.base_index ?? 0) + (c.echelon_index ?? 0) + ps;
                    const editing = draft?.id === c.id;
                    const endIso = day(c.effective_to) || (isCurrent ? today : day(rows[idx - 1]?.effective_from));
                    const months = monthsBetween(day(c.effective_from), endIso || today);
                    return (
                      <tr
                        key={c.id}
                        className={`border-b border-desk/70 transition-colors ${
                          isCurrent ? 'bg-navy/[0.06]' : idx % 2 ? 'bg-desk-chrome/50' : ''
                        } hover:bg-navy/[0.09]`}
                      >
                        <td className={`${td} font-mono text-admin-500`}>{rows.length - idx}</td>
                        <td className={`${td} font-bold text-ink`}>
                          {pickArFr(lang, c.grade_name_ar, c.grade_name_fr)}
                        </td>
                        <td className={td}>
                          {ps > 0 ? (
                            <span className="inline-flex items-center gap-1.5">
                              <span className="font-semibold">{c.poste_name_ar || '—'}</span>
                              <span className="rounded-sm border border-desk bg-desk-chrome px-1 font-mono text-[11px] text-ink-secondary">
                                {ps}
                              </span>
                            </span>
                          ) : (
                            <span className="text-admin-400">—</span>
                          )}
                        </td>
                        <td className={td}>{v(c.section)}</td>
                        <td className={`${td} text-center font-mono`}>{v(c.category_no)}</td>
                        <td className={`${td} text-center font-mono`}>
                          {isContract ? t('personnel.careerEchelonContract') : v(c.echelon)}
                        </td>
                        <td className={`${td} text-center font-mono`}>{v(c.base_index)}</td>
                        <td className={`${td} text-center font-mono`}>
                          {isContract ? (
                            <span dir="ltr">
                              {contractYearsFromIep(c.echelon_index)} (
                              {contractPctFromIep(c.echelon_index).toLocaleString(lang, {
                                maximumFractionDigits: 2,
                              })}
                              %)
                            </span>
                          ) : (
                            v(c.echelon_index)
                          )}
                        </td>
                        <td className={`${td} text-center font-mono`}>{ps > 0 ? ps : '—'}</td>
                        <td className={`${td} text-center font-mono font-bold text-navy`}>{total}</td>
                        <td className={td}>
                          {editing ? (
                            <input
                              type="date"
                              className="rounded-sm border border-strong bg-white px-1 py-0.5 font-mono"
                              value={draft.from}
                              onChange={(e) => setDraft({ ...draft, from: e.target.value })}
                            />
                          ) : (
                            <span className="font-mono">{day(c.effective_from) || '—'}</span>
                          )}
                        </td>
                        <td className={td}>
                          {editing ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="date"
                                className="rounded-sm border border-strong bg-white px-1 py-0.5 font-mono"
                                value={draft.to}
                                onChange={(e) => setDraft({ ...draft, to: e.target.value })}
                              />
                              <Button
                                variant="ghost"
                                title={t('personnel.careerEndToday')}
                                onClick={() => setDraft({ ...draft, to: today })}
                              >
                                {t('personnel.careerEndToday')}
                              </Button>
                              {draft.to && (
                                <Button
                                  variant="ghost"
                                  icon={Icons.cancel}
                                  title={t('personnel.careerClearEnd')}
                                  onClick={() => setDraft({ ...draft, to: '' })}
                                />
                              )}
                            </div>
                          ) : (
                            <span className="font-mono">{day(c.effective_to) || '—'}</span>
                          )}
                        </td>
                        <td className={`${td} text-ink-secondary`}>{fmtDuration(months)}</td>
                        <td className={td}>
                          {isCurrent && !c.effective_to ? (
                            <span className="rounded-sm bg-emerald-100 px-1.5 py-0.5 text-[11px] font-bold text-emerald-800">
                              {t('personnel.careerStatusCurrent')}
                            </span>
                          ) : (
                            <span className="rounded-sm bg-desk-chrome px-1.5 py-0.5 text-[11px] font-bold text-admin-500">
                              {t('personnel.careerStatusEnded')}
                            </span>
                          )}
                        </td>
                        {canEdit && (
                          <td className={td}>
                            <div className="flex justify-end gap-1">
                              {editing ? (
                                <>
                                  <Button
                                    variant="primary"
                                    icon={Icons.save}
                                    disabled={saving}
                                    onClick={() => void saveDates(draft)}
                                  >
                                    {t('common.save')}
                                  </Button>
                                  <Button variant="ghost" icon={Icons.cancel} onClick={() => setDraft(null)} />
                                </>
                              ) : (
                                <>
                                  <Button
                                    variant="ghost"
                                    icon={Icons.month}
                                    title={t('personnel.careerEditDates')}
                                    onClick={() =>
                                      setDraft({
                                        id: c.id,
                                        from: day(c.effective_from),
                                        to: day(c.effective_to),
                                      })
                                    }
                                  />
                                  {isCurrent && onEditCurrent && (
                                    <Button
                                      variant="ghost"
                                      icon={Icons.edit}
                                      title={t('personnel.editCurrentPost')}
                                      onClick={() => {
                                        onClose();
                                        onEditCurrent();
                                      }}
                                    />
                                  )}
                                  <Button
                                    variant="ghost"
                                    icon={Icons.delete}
                                    title={t('personnel.deleteCareer')}
                                    onClick={() => setConfirmDelete(c)}
                                  />
                                </>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Dialog>
      <ConfirmDialog
        open={confirmDelete !== null}
        danger
        title={t('personnel.deleteCareer')}
        message={t('personnel.deleteCareerConfirm')}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        onConfirm={() => confirmDelete && void deleteRow(confirmDelete)}
        onCancel={() => setConfirmDelete(null)}
      />
    </>
  );
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-sm border border-desk bg-desk-chrome/60 px-3 py-2">
      <div className="text-[11px] font-medium text-admin-500">{label}</div>
      <div className="mt-0.5 truncate text-sm font-bold text-navy">{value}</div>
    </div>
  );
}
