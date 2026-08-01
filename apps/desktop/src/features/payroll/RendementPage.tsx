import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Checkbox,
  CommandBar,
  CommandSep,
  ConfirmDialog,
  DataGrid,
  Dialog,
  PageFrame,
  TextField,
  ToolbarField,
  ToolbarMenu,
  ToolbarSelect,
  useFlash,
} from '../../components/ui';
import { queryAll, runSql } from '../../db/client';
import { useAuth } from '../auth/types';
import { scheduleAfterMutation } from '../sync';
import {
  calculateRendement,
  DEFAULT_PAYROLL_SCOPE,
  filterByPayrollScope,
  isActiveForPayroll,
  PAYMENT_CHANNEL_FILTERS,
  quarterLabelAr,
  quarterLabelFr,
  type PaymentChannelFilter,
  type PayrollListScope,
  type RendementQuarter,
  type WorkerScope,
} from '@paie/shared';
import {
  calcForWorker,
  loadWorkerForCalc,
  parseDa,
  type SlipAdj,
  type WorkerCalcRow,
} from './payrollCalc';
import { usePayrollReport } from './PayrollReportProvider';
import type { RendementReportKind } from './rendementReports';
import { matchesWorkerSearch } from '../../lib/workerSearch';
import { PaieWorkspaceTabs } from './PaieWorkspaceTabs';

interface AddCandidate {
  id: string;
  matricule: string | null;
  last_name_ar: string | null;
  first_name_ar: string | null;
  last_name_fr: string | null;
  first_name_fr: string | null;
  status_code: string | null;
  career_state: string | null;
}

interface PeriodRow {
  id: string;
  year: number;
  quarter: number;
  status: string;
}

interface LineRow {
  id: string;
  employee_id: string;
  matricule: string | null;
  last_name_ar: string | null;
  first_name_ar: string | null;
  last_name_fr: string | null;
  first_name_fr: string | null;
  note: number;
  absence_days: number;
  brut_mensuel: number;
  brut_trimestriel: number;
  ss: number;
  irg: number;
  absence_deduction: number;
  net: number;
  net_mensuel: number;
  employment_type: string | null;
  filiere_code: string | null;
  payment_method_code: string | null;
}

const EMPTY_ADJ: SlipAdj = {
  absence_days: 0,
  mutuelle_da: 0,
  oeuvre_social_da: 0,
  other_deduction_da: 0,
};

function currentQuarter(): RendementQuarter {
  return (Math.floor(new Date().getMonth() / 3) + 1) as RendementQuarter;
}

export function RendementPage() {
  const { t, i18n } = useTranslation();
  const { flash } = useFlash();
  const { openRendementReport, setRendementPagePrefill } = usePayrollReport();
  const { hasRole } = useAuth();
  const canEdit = hasRole('accountant', 'admin');
  const [year, setYear] = useState(new Date().getFullYear());
  const [quarter, setQuarter] = useState<RendementQuarter>(currentQuarter());
  const [period, setPeriod] = useState<PeriodRow | null>(null);
  const [lines, setLines] = useState<LineRow[]>([]);
  const [noteDraft, setNoteDraft] = useState<Record<string, number>>({});
  const [joursDraft, setJoursDraft] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [listScope, setListScope] = useState<PayrollListScope>(DEFAULT_PAYROLL_SCOPE);
  const [search, setSearch] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [addCandidates, setAddCandidates] = useState<AddCandidate[]>([]);
  const [addSelected, setAddSelected] = useState<Record<string, boolean>>({});
  const [addSearch, setAddSearch] = useState('');
  const [addBusy, setAddBusy] = useState(false);
  const [removeLineId, setRemoveLineId] = useState<string | null>(null);

  const immutable = period?.status === 'closed';

  const filteredAddCandidates = useMemo(
    () =>
      addCandidates.filter((c) =>
        matchesWorkerSearch(
          addSearch,
          c.matricule,
          c.last_name_ar,
          c.first_name_ar,
          c.last_name_fr,
          c.first_name_fr,
        ),
      ),
    [addCandidates, addSearch],
  );
  const addSelectedCount = Object.values(addSelected).filter(Boolean).length;

  useEffect(() => {
    setRendementPagePrefill({
      year,
      quarter,
      workerScope: listScope.workerScope,
      paymentChannel: listScope.paymentChannel,
    });
    return () => setRendementPagePrefill(null);
  }, [
    year,
    quarter,
    listScope.workerScope,
    listScope.paymentChannel,
    setRendementPagePrefill,
  ]);

  function openReport(kind: RendementReportKind) {
    openRendementReport(kind, {
      initial: {
        year,
        quarter,
        workerScope: listScope.workerScope,
        paymentChannel: listScope.paymentChannel,
      },
    });
  }

  function qLabel(q: number): string {
    const qq = q as RendementQuarter;
    return i18n.language.startsWith('fr') ? quarterLabelFr(qq) : quarterLabelAr(qq);
  }

  async function reloadPeriod(y: number, q: RendementQuarter) {
    const rows = await queryAll<PeriodRow>(
      `SELECT id, year, quarter, status FROM rendement_periods
       WHERE year=? AND quarter=? AND is_deleted=0 LIMIT 1`,
      [y, q],
    );
    const p = rows[0] ?? null;
    setPeriod(p);
    if (!p) {
      setLines([]);
      setNoteDraft({});
      setJoursDraft({});
      return;
    }
    const list = await queryAll<LineRow>(
      `SELECT r.id, r.employee_id, r.note, r.absence_days,
              r.brut_mensuel, r.brut_trimestriel, r.ss, r.irg, r.absence_deduction,
              r.net, r.net_mensuel,
              e.matricule, e.last_name_ar, e.first_name_ar,
              e.last_name_fr, e.first_name_fr,
              e.employment_type, e.filiere_code,
              pm.code AS payment_method_code
       FROM rendement_lines r
       JOIN employees e ON e.id = r.employee_id
       LEFT JOIN ref_payment_method pm ON pm.id = e.payment_method_id AND pm.is_deleted=0
       WHERE r.period_id=? AND r.is_deleted=0
       ORDER BY e.last_name_ar`,
      [p.id],
    );
    setLines(list);
    setNoteDraft({});
    setJoursDraft({});
  }

  useEffect(() => {
    void reloadPeriod(year, quarter);
  }, [year, quarter]);

  async function openOrCreatePeriod() {
    if (!canEdit) return;
    setBusy(true);
    try {
      const existing = await queryAll<PeriodRow>(
        `SELECT id, year, quarter, status FROM rendement_periods
         WHERE year=? AND quarter=? AND is_deleted=0 LIMIT 1`,
        [year, quarter],
      );
      if (existing[0]) {
        setPeriod(existing[0]);
        await reloadPeriod(year, quarter);
        flash(t('rendement.periodExists'));
        return;
      }
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      await runSql(
        `INSERT INTO rendement_periods (id, year, quarter, status, created_at, updated_at, is_deleted, is_synced)
         VALUES (?, ?, ?, 'draft', ?, ?, 0, 0)`,
        [id, year, quarter, now, now],
      );
      await reloadPeriod(year, quarter);
      flash(t('rendement.periodOpened'));
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  function noteValue(row: LineRow): number {
    if (Object.prototype.hasOwnProperty.call(noteDraft, row.id)) return noteDraft[row.id]!;
    return parseDa(row.note);
  }

  function joursValue(row: LineRow): number {
    if (Object.prototype.hasOwnProperty.call(joursDraft, row.id)) return joursDraft[row.id]!;
    return parseDa(row.absence_days);
  }

  async function calculateAll() {
    if (!canEdit || !period || immutable) return;
    setBusy(true);
    try {
      const workersRaw = await queryAll<WorkerCalcRow>(
        `SELECT e.id, e.children_count, e.children_over_10, e.spouse_unemployed, e.filiere_code,
                e.employment_type, e.marital_status, e.is_handicapped, e.status_code, e.career_state,
                pm.code AS payment_method_code,
                c.category_no, c.echelon_index, c.base_index, c.poste_superieur_index,
                g.name_ar AS grade_name_ar
         FROM employees e
         LEFT JOIN employee_career c ON c.id = (
           SELECT c2.id FROM employee_career c2
           WHERE c2.employee_id = e.id AND c2.is_deleted=0 AND c2.effective_to IS NULL
           ORDER BY c2.updated_at DESC
           LIMIT 1
         )
         LEFT JOIN ref_grade g ON g.id = c.grade_id AND g.is_deleted=0
         LEFT JOIN ref_payment_method pm ON pm.id = e.payment_method_id AND pm.is_deleted=0
         WHERE e.is_deleted=0 AND IFNULL(e.status_code,'1')='1'`,
      );
      // Guard: one row per employee even if career join ever duplicates
      const deduped = [...new Map(workersRaw.map((w) => [w.id, w])).values()].filter(
        isActiveForPayroll,
      );
      const workers = filterByPayrollScope(deduped, listScope);
      const now = new Date().toISOString();
      const existing = await queryAll<{ id: string; employee_id: string; note: number; absence_days: number }>(
        `SELECT id, employee_id, note, absence_days FROM rendement_lines
         WHERE period_id=? AND is_deleted=0`,
        [period.id],
      );
      const byEmp = new Map(existing.map((r) => [r.employee_id, r]));

      for (const w of workers) {
        const prev = byEmp.get(w.id);
        const note = prev
          ? Object.prototype.hasOwnProperty.call(noteDraft, prev.id)
            ? noteDraft[prev.id]!
            : parseDa(prev.note)
          : 30;
        const absenceDays = prev
          ? Object.prototype.hasOwnProperty.call(joursDraft, prev.id)
            ? joursDraft[prev.id]!
            : parseDa(prev.absence_days)
          : 0;
        const pay = calcForWorker(w, EMPTY_ADJ);
        const calc = calculateRendement({
          baseSalary: pay.sb,
          iep: pay.iep,
          note,
          absenceDays,
        });
        if (prev) {
          await runSql(
            `UPDATE rendement_lines SET
              note=?, absence_days=?, base_salary=?, iep=?,
              brut_mensuel=?, brut_trimestriel=?, ss=?, irg=?,
              absence_deduction=?, total_deductions=?, net=?, net_mensuel=?,
              updated_at=?
             WHERE id=?`,
            [
              calc.note,
              calc.absenceDays,
              calc.baseSalary,
              calc.iep,
              calc.brutMensuel,
              calc.brutTrimestriel,
              calc.ss,
              calc.irg,
              calc.absenceDeduction,
              calc.totalDeductions,
              calc.net,
              calc.netMensuel,
              now,
              prev.id,
            ],
          );
        } else {
          const lineId = crypto.randomUUID();
          await runSql(
            `INSERT INTO rendement_lines (
              id, period_id, employee_id, note, absence_days, base_salary, iep,
              brut_mensuel, brut_trimestriel, ss, irg, absence_deduction,
              total_deductions, net, net_mensuel, created_at, updated_at, is_deleted, is_synced
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`,
            [
              lineId,
              period.id,
              w.id,
              calc.note,
              calc.absenceDays,
              calc.baseSalary,
              calc.iep,
              calc.brutMensuel,
              calc.brutTrimestriel,
              calc.ss,
              calc.irg,
              calc.absenceDeduction,
              calc.totalDeductions,
              calc.net,
              calc.netMensuel,
              now,
              now,
            ],
          );
          byEmp.set(w.id, {
            id: lineId,
            employee_id: w.id,
            note: calc.note,
            absence_days: calc.absenceDays,
          });
        }
      }

      await runSql(`UPDATE rendement_periods SET status='calculated', updated_at=? WHERE id=?`, [
        now,
        period.id,
      ]);
      await reloadPeriod(year, quarter);
      flash(t('rendement.calculated'));
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function openAddWorkers() {
    if (!canEdit || !period || immutable) return;
    const raw = await queryAll<AddCandidate>(
      `SELECT e.id, e.matricule, e.last_name_ar, e.first_name_ar, e.last_name_fr, e.first_name_fr,
              e.status_code, e.career_state
       FROM employees e
       WHERE e.is_deleted=0 AND IFNULL(e.status_code,'1')='1'
         AND e.id NOT IN (
           SELECT r.employee_id FROM rendement_lines r
           WHERE r.period_id=? AND r.is_deleted=0
         )
       ORDER BY e.last_name_ar, e.first_name_ar`,
      [period.id],
    );
    setAddCandidates(raw.filter(isActiveForPayroll));
    setAddSelected({});
    setAddSearch('');
    setAddOpen(true);
  }

  async function confirmAddWorkers() {
    if (!canEdit || !period || immutable || addBusy) return;
    const ids = Object.entries(addSelected)
      .filter(([, on]) => on)
      .map(([id]) => id);
    if (ids.length === 0) {
      flash(t('rendement.addNeedSelect'), 'error');
      return;
    }
    setAddBusy(true);
    try {
      const now = new Date().toISOString();
      let n = 0;
      for (const employeeId of ids) {
        const worker = await loadWorkerForCalc(employeeId);
        if (!worker || !isActiveForPayroll(worker)) continue;
        const pay = calcForWorker(worker, EMPTY_ADJ);
        const calc = calculateRendement({
          baseSalary: pay.sb,
          iep: pay.iep,
          note: 30,
          absenceDays: 0,
        });
        const lineId = crypto.randomUUID();
        await runSql(
          `INSERT INTO rendement_lines (
            id, period_id, employee_id, note, absence_days, base_salary, iep,
            brut_mensuel, brut_trimestriel, ss, irg, absence_deduction,
            total_deductions, net, net_mensuel, created_at, updated_at, is_deleted, is_synced
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`,
          [
            lineId,
            period.id,
            employeeId,
            calc.note,
            calc.absenceDays,
            calc.baseSalary,
            calc.iep,
            calc.brutMensuel,
            calc.brutTrimestriel,
            calc.ss,
            calc.irg,
            calc.absenceDeduction,
            calc.totalDeductions,
            calc.net,
            calc.netMensuel,
            now,
            now,
          ],
        );
        scheduleAfterMutation('rendement_lines', lineId);
        n += 1;
      }
      if (period.status === 'draft' && n > 0) {
        await runSql(`UPDATE rendement_periods SET status='calculated', updated_at=? WHERE id=?`, [
          now,
          period.id,
        ]);
        scheduleAfterMutation('rendement_periods', period.id);
      }
      await reloadPeriod(year, quarter);
      setAddOpen(false);
      flash(t('rendement.addDone', { count: n }));
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setAddBusy(false);
    }
  }

  async function removeFromPeriod(lineId: string) {
    if (!canEdit || !period || immutable) return;
    const now = new Date().toISOString();
    await runSql(
      `UPDATE rendement_lines SET is_deleted=1, updated_at=?, is_synced=0 WHERE id=? AND is_deleted=0`,
      [now, lineId],
    );
    scheduleAfterMutation('rendement_lines', lineId);
    setRemoveLineId(null);
    await reloadPeriod(year, quarter);
    flash(t('rendement.removeDone'));
  }

  async function closePeriod() {
    if (!canEdit || !period || immutable) return;
    await runSql(`UPDATE rendement_periods SET status='closed', updated_at=? WHERE id=?`, [
      new Date().toISOString(),
      period.id,
    ]);
    await reloadPeriod(year, quarter);
    flash(t('rendement.closed'));
  }

  function fmt(n: number): string {
    return n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  const scopedLines = filterByPayrollScope(lines, listScope);
  const displayLines = scopedLines.filter((r) =>
    matchesWorkerSearch(
      search,
      r.matricule,
      r.last_name_ar,
      r.first_name_ar,
      r.last_name_fr,
      r.first_name_fr,
    ),
  );

  return (
    <PageFrame
      title={t('payroll.workspaceTitle')}
      subtitle={t('rendement.subtitle')}
      tabs={<PaieWorkspaceTabs active="payroll-rendement" />}
      command={
        <CommandBar>
          <ToolbarField
            className="!w-20"
            type="number"
            title={t('common.year')}
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
          />
          <ToolbarSelect
            className="!w-40"
            value={String(quarter)}
            onChange={(e) => setQuarter(Number(e.target.value) as RendementQuarter)}
            aria-label={t('rendement.quarter')}
          >
            {([1, 2, 3, 4] as RendementQuarter[]).map((q) => (
              <option key={q} value={q}>
                {qLabel(q)}
              </option>
            ))}
          </ToolbarSelect>
          <CommandSep />
          <ToolbarField
            className="!min-w-[160px] flex-1"
            placeholder={t('common.searchWorker')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <ToolbarSelect
            className="!w-28"
            value={listScope.workerScope}
            onChange={(e) =>
              setListScope({ ...listScope, workerScope: e.target.value as WorkerScope })
            }
            aria-label={t('payroll.scopeWorker')}
          >
            <option value="all">{t('payroll.scopeAll')}</option>
            <option value="titulaire">{t('personnel.typeTitulaire')}</option>
            <option value="contractuel">{t('personnel.typeContractuel')}</option>
          </ToolbarSelect>
          <ToolbarSelect
            className="!w-28"
            value={listScope.paymentChannel}
            onChange={(e) =>
              setListScope({
                ...listScope,
                paymentChannel: e.target.value as PaymentChannelFilter,
              })
            }
            aria-label={t('payroll.scopePayment')}
          >
            <option value="all">{t('payroll.scopePayAll')}</option>
            {PAYMENT_CHANNEL_FILTERS.map((c) => (
              <option key={c} value={c}>
                {t(`payroll.channel${c === 'BANKS' ? 'Banks' : c === 'TRESOR' ? 'Tresor' : 'Ccp'}`)}
              </option>
            ))}
          </ToolbarSelect>
          {period && (
            <span className="inline-flex h-7 items-center text-[11px] text-ink-secondary">
              {t('payroll.status')}:{' '}
              <strong className="ms-1">
                {period.status === 'draft'
                  ? t('payroll.statusDraft')
                  : period.status === 'calculated'
                    ? t('payroll.statusCalculated')
                    : t('payroll.statusClosed')}
              </strong>
            </span>
          )}
          {canEdit && (
            <>
              <CommandSep />
              <Button variant="secondary" disabled={busy} onClick={() => void openOrCreatePeriod()}>
                {t('rendement.openPeriod')}
              </Button>
              <Button
                variant="primary"
                disabled={busy || !period || immutable}
                onClick={() => void calculateAll()}
              >
                {t('rendement.calculate')}
              </Button>
              <Button
                variant="successOutline"
                disabled={busy || !period || immutable}
                onClick={() => void openAddWorkers()}
              >
                {t('rendement.addWorkers')}
              </Button>
              <Button
                variant="secondary"
                disabled={busy || !period || immutable}
                onClick={() => void closePeriod()}
              >
                {t('rendement.close')}
              </Button>
            </>
          )}
          <CommandSep />
          <ToolbarMenu
            label={t('payroll.printMenu')}
            items={[
              {
                id: 'rendement-list',
                label: t('rendement.printList'),
                onClick: () => openReport('print-rendement-list'),
              },
              {
                id: 'mandat-pri',
                label: t('rendement.printMandat'),
                onClick: () => openReport('print-mandat-pri'),
              },
            ]}
          />
          {canEdit && (
            <ToolbarMenu
              label={t('payroll.exportMenu')}
              items={[
                {
                  id: 'ccp',
                  label: t('rendement.exportCcp'),
                  onClick: () => openReport('export-pri-ccp'),
                },
                {
                  id: 'tresor',
                  label: t('rendement.exportTresor'),
                  onClick: () => openReport('export-pri-tresor'),
                },
                {
                  id: 'banks',
                  label: t('rendement.exportBanks'),
                  onClick: () => openReport('export-pri-banks'),
                },
              ]}
            />
          )}
        </CommandBar>
      }
    >
      <DataGrid
        rows={displayLines}
        rowNumbers
        empty={period ? t('rendement.emptyHint') : t('rendement.needPeriod')}
        columns={[
          {
            key: 'mat',
            header: t('personnel.colMatricule'),
            width: '90px',
            className: 'font-mono',
            cell: (r) => r.matricule,
          },
          {
            key: 'name',
            header: t('personnel.colName'),
            cell: (r) => `${r.last_name_ar ?? ''} ${r.first_name_ar ?? ''}`,
          },
          {
            key: 'note',
            header: t('rendement.colNote'),
            width: '64px',
            stopRowClick: true,
            cell: (r) =>
              canEdit && !immutable ? (
                <input
                  type="number"
                  min={0}
                  max={40}
                  step={1}
                  className="desk-control h-6 w-12 px-1 text-end font-mono text-[11px]"
                  value={noteValue(r)}
                  onChange={(e) =>
                    setNoteDraft((prev) => ({ ...prev, [r.id]: Number(e.target.value) }))
                  }
                />
              ) : (
                <span className="font-mono">{parseDa(r.note)}</span>
              ),
          },
          {
            key: 'jours',
            header: t('rendement.colJours'),
            width: '64px',
            stopRowClick: true,
            cell: (r) =>
              canEdit && !immutable ? (
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  className="desk-control h-6 w-12 px-1 text-end font-mono text-[11px]"
                  value={joursValue(r)}
                  onChange={(e) =>
                    setJoursDraft((prev) => ({ ...prev, [r.id]: Number(e.target.value) }))
                  }
                />
              ) : (
                <span className="font-mono">{parseDa(r.absence_days)}</span>
              ),
          },
          {
            key: 'brutM',
            header: t('rendement.colBrutM'),
            width: '88px',
            className: 'font-mono',
            cell: (r) => fmt(parseDa(r.brut_mensuel)),
          },
          {
            key: 'brutT',
            header: t('rendement.colBrutT'),
            width: '88px',
            className: 'font-mono',
            cell: (r) => fmt(parseDa(r.brut_trimestriel)),
          },
          {
            key: 'net',
            header: t('rendement.colNet'),
            width: '88px',
            className: 'font-mono font-semibold',
            cell: (r) => fmt(parseDa(r.net)),
          },
          {
            key: 'netM',
            header: t('rendement.colNetM'),
            width: '88px',
            className: 'font-mono',
            cell: (r) => fmt(parseDa(r.net_mensuel)),
          },
          ...(canEdit && !immutable
            ? [
                {
                  key: 'rm',
                  header: t('rendement.removeFromPeriod'),
                  width: '100px',
                  stopRowClick: true as const,
                  cell: (r: LineRow) => (
                    <Button
                      variant="dangerOutline"
                      className="!px-2"
                      onClick={() => setRemoveLineId(r.id)}
                    >
                      {t('rendement.removeFromPeriod')}
                    </Button>
                  ),
                },
              ]
            : []),
        ]}
      />
      <ConfirmDialog
        open={!!removeLineId}
        title={t('rendement.removeFromPeriod')}
        message={t('rendement.removeConfirm')}
        danger
        confirmLabel={t('rendement.removeFromPeriod')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setRemoveLineId(null)}
        onConfirm={() => removeLineId && void removeFromPeriod(removeLineId)}
      />
      <Dialog
        open={addOpen}
        title={t('rendement.addWorkers')}
        wide
        onClose={() => {
          if (!addBusy) setAddOpen(false);
        }}
        footer={
          <>
            <Button variant="secondary" disabled={addBusy} onClick={() => setAddOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="successOutline"
              disabled={addBusy || addSelectedCount === 0}
              onClick={() => void confirmAddWorkers()}
            >
              {addBusy
                ? t('common.loading')
                : t('rendement.addConfirm', { count: addSelectedCount })}
            </Button>
          </>
        }
      >
        <p className="mb-2 text-[11px] text-ink-muted">{t('rendement.addHelp')}</p>
        <TextField
          label={t('common.searchWorker')}
          value={addSearch}
          onChange={(e) => setAddSearch(e.target.value)}
        />
        {filteredAddCandidates.length === 0 ? (
          <p className="mt-2 text-ink-muted">{t('rendement.addEmpty')}</p>
        ) : (
          <div className="mt-2 max-h-[40vh] overflow-auto rounded-sm border border-desk">
            <div className="sticky top-0 flex items-center gap-2 border-b border-desk bg-desk-chrome px-2 py-1">
              <Checkbox
                checked={
                  filteredAddCandidates.length > 0 &&
                  filteredAddCandidates.every((c) => addSelected[c.id])
                }
                onChange={(e) => {
                  const on = e.target.checked;
                  setAddSelected((prev) => {
                    const next = { ...prev };
                    for (const c of filteredAddCandidates) next[c.id] = on;
                    return next;
                  });
                }}
                label={t('payroll.addSelectAll')}
              />
              <span className="text-[10px] text-ink-muted">
                {addSelectedCount}/{filteredAddCandidates.length}
              </span>
            </div>
            <ul className="divide-y divide-desk">
              {filteredAddCandidates.map((c) => (
                <li key={c.id} className="px-2 py-1">
                  <Checkbox
                    checked={!!addSelected[c.id]}
                    onChange={(e) =>
                      setAddSelected((prev) => ({ ...prev, [c.id]: e.target.checked }))
                    }
                    label={
                      <span>
                        <span className="font-mono text-[11px]">{c.matricule ?? '—'}</span>
                        {' · '}
                        {`${c.last_name_ar ?? ''} ${c.first_name_ar ?? ''}`.trim() || c.id}
                      </span>
                    }
                  />
                </li>
              ))}
            </ul>
          </div>
        )}
      </Dialog>
    </PageFrame>
  );
}
