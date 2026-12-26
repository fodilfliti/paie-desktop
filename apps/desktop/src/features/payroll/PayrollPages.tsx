import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  contractPctFromIep,
  contractYearsFromIep,
  isContractEchelon,
} from '@paie/shared';
import { formatMonthOption } from '../../lib/labels';
import {
  Button,
  Checkbox,
  CommandBar,
  CommandSep,
  ConfirmDialog,
  DataGrid,
  Dialog,
  FilterCount,
  FilterSearch,
  GridFilterBar,
  PageFrame,
  SegmentedFilter,
  TextField,
  ToolbarMenu,
  ToolbarSelect,
  useFlash,
  Icons,
} from '../../components/ui';
import { queryAll, runSql } from '../../db/client';
import { showAdvancedAdminTools, showCnasDetailReport } from '../../config/env';
import { pickArFr } from '../../lib/labels';
import { useAuth } from '../auth/types';
import { usePayrollReport } from './PayrollReportProvider';
import { PAYROLL_REPORTS, type PayrollReportKind } from './payrollReports';
import {
  loadPrintLocale,
  openBulletinPrint,
  openDecomptePrint,
  savePrintLocale,
} from '../print/openDecomptePrint';
import { loadOrgHeader } from '../print/loadOrgHeader';
import type { DocumentLocale } from '../../types/printTemplate';
import {
  buildBulletinDocument,
  buildDecompteDocument,
  decompteVariantForFiliere,
  DEFAULT_PAYROLL_SCOPE,
  filterByPayrollScope,
  isActiveForPayroll,
  PAYMENT_CHANNEL_FILTERS,
  type PaymentChannelFilter,
  type PayrollListScope,
  type WorkerScope,
} from '@paie/shared';
import { PendingPayBanner } from './PendingPayBanner';
import { pickDefaultPayrollRun } from './runPayrollReport';
import {
  calcForWorker,
  decodeFieldValue,
  loadRendementMensuel,
  loadWorkerForCalc,
  payslipPrintIdentity,
  mapWorkerCalcRow,
  parseDa,
  persistPayslipCalc,
  emptySlipAdj,
  slipAdjFromRow,
  loadMonthlyDedPriorYearDa,
  PAY_EMP_COLS_SQL,
  PAY_METHOD_JOIN_SQL,
  PAY_SNAP_JOIN_SQL,
  WORKER_CALC_FROM_SQL,
  WORKER_CALC_SELECT_SQL,
  type SlipAdj,
} from './payrollCalc';
import { matchesWorkerSearch } from '../../lib/workerSearch';
import { scheduleAfterMutation } from '../sync';
import { PaieWorkspaceTabs } from './PaieWorkspaceTabs';
import {
  closeCurrentDetailWindow,
  isDetailWindow,
  setDetailWindowTitle,
} from '../windows/detailEvents';
import { openSlipWindow, openWorkerQuickWindow } from '../windows/detailWindows';
import { useDetailWindowRefresh } from '../windows/useDetailWindowRefresh';

/** Immutable (closed / imported) months never change — cache decoded slips to avoid repeated SQL + decrypt calls. */
const closedMonthSlipsCache = new Map<string, SlipRow[]>();

interface AddCandidate {
  id: string;
  matricule: string | null;
  last_name_ar: string | null;
  first_name_ar: string | null;
  last_name_fr: string | null;
  first_name_fr: string | null;
}

function payrollStatusLabel(status: string, t: (k: string) => string): string {
  const map: Record<string, string> = {
    draft: 'payroll.statusDraft',
    calculated: 'payroll.statusCalculated',
    imported: 'payroll.statusImported',
    closed: 'payroll.statusClosed',
  };
  const key = map[status];
  return key ? t(key) : status;
}

interface RunRow {
  id: string;
  year: number;
  month: number;
  status: string;
}

interface SlipRow {
  id: string;
  employee_id: string;
  matricule: string | null;
  last_name_ar: string | null;
  first_name_ar: string | null;
  last_name_fr: string | null;
  first_name_fr: string | null;
  net_enc: string | null;
  gross_enc: string | null;
  absence_days: number | null;
  oeuvre_social_da: number | null;
  other_deduction_da: number | null;
  employment_type: string | null;
  filiere_code: string | null;
  payment_method_code: string | null;
  payment_name_ar: string | null;
  payment_name_fr: string | null;
}

/** Local list edits before batch recalc (jours / OS / retenues mensuelles). */
type SlipListAdjDraft = {
  absence_days?: number;
  oeuvre_social_da?: number;
  other_deduction_da?: number;
};

export function PayrollPage() {
  const { t, i18n } = useTranslation();
  const { flash } = useFlash();
  const { openPayrollReport, setPayrollPagePrefill } = usePayrollReport();
  const { go, hasRole, canAccess, nav, user } = useAuth();
  const canCalc = hasRole('accountant', 'admin');
  const showDevTools = showAdvancedAdminTools(user?.username);
  const [runs, setRuns] = useState<RunRow[]>([]);
  const [slips, setSlips] = useState<SlipRow[]>([]);
  const [newYear, setNewYear] = useState(new Date().getFullYear());
  const [newMonth, setNewMonth] = useState(new Date().getMonth() + 1);
  const [confirmClose, setConfirmClose] = useState(false);
  /** Dev-only: unlock imported/closed month for edit (cutover experiments). */
  const [confirmReopen, setConfirmReopen] = useState(false);
  const [adjDraft, setAdjDraft] = useState<Record<string, SlipListAdjDraft>>({});
  const [search, setSearch] = useState('');
  /** Defer list filter so typing in search stays responsive on large months. */
  const deferredSearch = useDeferredValue(search);
  const [adjDirty, setAdjDirty] = useState(false);
  const [calcBusy, setCalcBusy] = useState(false);
  const [listScope, setListScope] = useState<PayrollListScope>(DEFAULT_PAYROLL_SCOPE);
  const [addOpen, setAddOpen] = useState(false);
  const [addCandidates, setAddCandidates] = useState<AddCandidate[]>([]);
  const [addSelected, setAddSelected] = useState<Record<string, boolean>>({});
  const [addSearch, setAddSearch] = useState('');
  const deferredAddSearch = useDeferredValue(addSearch);
  const [addBusy, setAddBusy] = useState(false);
  const [removeSlipId, setRemoveSlipId] = useState<string | null>(null);
  /** Dev: source month for copying œuvres sociales / absence days onto this month. */
  const [devCopySourceRunId, setDevCopySourceRunId] = useState('');

  const runId = nav.runId ?? '';
  // Focus mode disabled for now: navigating from detail to list should show the full list.
  const focusWorkerId: string | null = null;

  function selectRun(id: string) {
    go({ page: 'payroll', runId: id, workerId: focusWorkerId });
  }

  async function reloadRuns() {
    const r = await queryAll<RunRow>(
      `SELECT id, year, month, status FROM payroll_runs WHERE is_deleted=0
       ORDER BY year DESC, month DESC`,
    );
    setRuns(r);
    const def = pickDefaultPayrollRun(r);
    if (!runId && def) {
      go({ page: 'payroll', runId: def.id, workerId: focusWorkerId });
    } else if (runId && !r.some((x) => x.id === runId) && def) {
      go({ page: 'payroll', runId: def.id, workerId: focusWorkerId });
    }
    return r;
  }

  async function reloadSlips(id: string, force = false) {
    const runMeta = runs.find((r) => r.id === id);
    const isFrozen = runMeta?.status === 'closed' || runMeta?.status === 'imported';
    if (!force && isFrozen && closedMonthSlipsCache.has(id)) {
      setSlips(closedMonthSlipsCache.get(id)!);
      setAdjDraft({});
      setAdjDirty(false);
      return;
    }
    const rows = await queryAll<SlipRow>(
      `SELECT p.id, p.employee_id, p.net_enc, p.gross_enc, p.absence_days,
              p.oeuvre_social_da, p.other_deduction_da,
              e.matricule, e.last_name_ar, e.first_name_ar,
              e.last_name_fr, e.first_name_fr,
              ${PAY_EMP_COLS_SQL},
              pm.code AS payment_method_code,
              pm.name_ar AS payment_name_ar,
              pm.name_fr AS payment_name_fr
       FROM payslips p
       JOIN employees e ON e.id = p.employee_id
       ${PAY_SNAP_JOIN_SQL}
       ${PAY_METHOD_JOIN_SQL}
       WHERE p.run_id=? AND p.is_deleted=0
       ORDER BY e.last_name_ar`,
      [id],
    );
    const revealed = await Promise.all(
      rows.map(async (s) => ({
        ...s,
        net_enc: await decodeFieldValue(s.net_enc),
        gross_enc: await decodeFieldValue(s.gross_enc),
      })),
    );
    if (isFrozen) {
      closedMonthSlipsCache.set(id, revealed);
    } else {
      closedMonthSlipsCache.delete(id);
    }
    setSlips(revealed);
    setAdjDraft({});
    setAdjDirty(false);
  }

  useEffect(() => {
    void reloadRuns();
  }, []);

  const [detailRefreshTick, setDetailRefreshTick] = useState(0);
  useDetailWindowRefresh(() => {
    void reloadRuns();
    // Do not wipe unsaved inline adjustments in the list.
    if (runId && !adjDirty) void reloadSlips(runId);
    setDetailRefreshTick((n) => n + 1);
  });

  useEffect(() => {
    if (!runId) {
      setSlips([]);
      setAdjDraft({});
      setAdjDirty(false);
      return;
    }
    void reloadSlips(runId);
  }, [runId]);

  const current = runs.find((r) => r.id === runId);
  const immutable = current?.status === 'imported' || current?.status === 'closed';
  const chrono = [...runs].sort((a, b) => a.year * 12 + a.month - (b.year * 12 + b.month));
  const chronoIdx = chrono.findIndex((r) => r.id === runId);
  const prevRun = chronoIdx > 0 ? chrono[chronoIdx - 1] : null;
  const nextRun = chronoIdx >= 0 && chronoIdx < chrono.length - 1 ? chrono[chronoIdx + 1] : null;

  const scopedSlips = useMemo(
    () => filterByPayrollScope(slips, listScope),
    [slips, listScope],
  );
  const focusedSlips = useMemo(
    () =>
      focusWorkerId
        ? scopedSlips.filter((s) => s.employee_id === focusWorkerId)
        : scopedSlips,
    [scopedSlips, focusWorkerId],
  );
  const displaySlips = useMemo(
    () =>
      focusedSlips.filter((s) =>
        matchesWorkerSearch(
          deferredSearch,
          s.matricule,
          s.last_name_ar,
          s.first_name_ar,
          s.last_name_fr,
          s.first_name_fr,
        ),
      ),
    [focusedSlips, deferredSearch],
  );

  const viewYear = current?.year ?? newYear;
  const viewMonth = current?.month ?? newMonth;
  const yearChoices = Array.from(
    new Set([...runs.map((r) => r.year), viewYear, viewYear - 1, viewYear + 1]),
  ).sort((a, b) => b - a);

  /** Publish toolbar filters so MenuBar reports prefill the same values. */
  useEffect(() => {
    setPayrollPagePrefill({
      year: viewYear,
      month: viewMonth,
      workerScope: listScope.workerScope,
      paymentChannel: listScope.paymentChannel,
    });
    return () => setPayrollPagePrefill(null);
  }, [
    viewYear,
    viewMonth,
    listScope.workerScope,
    listScope.paymentChannel,
    setPayrollPagePrefill,
  ]);

  /** Keep create fields locked to the selected run. */
  useEffect(() => {
    if (!current) return;
    setNewYear(current.year);
    setNewMonth(current.month);
  }, [current?.id, current?.year, current?.month]);

  /** Jump to year+month run if it exists; otherwise arm create fields. */
  function goYearMonth(year: number, month: number) {
    setNewYear(year);
    setNewMonth(month);
    const existing = runs.find((r) => r.year === year && r.month === month);
    if (existing) {
      selectRun(existing.id);
      return;
    }
    // No run for this pair — clear selection so grid is empty until create
    go({ page: 'payroll', runId: null, workerId: focusWorkerId });
  }

  function onYearChange(year: number) {
    // Prefer same month in the new year; else latest month that exists that year; else keep month for create
    const same = runs.find((r) => r.year === year && r.month === viewMonth);
    if (same) {
      selectRun(same.id);
      return;
    }
    const inYear = runs
      .filter((r) => r.year === year)
      .sort((a, b) => b.month - a.month);
    if (inYear[0]) {
      selectRun(inYear[0].id);
      return;
    }
    goYearMonth(year, viewMonth);
  }

  function onMonthChange(month: number) {
    goYearMonth(viewYear, month);
  }

  function shiftMonth(delta: number) {
    let y = viewYear;
    let m = viewMonth + delta;
    while (m < 1) {
      m += 12;
      y -= 1;
    }
    while (m > 12) {
      m -= 12;
      y += 1;
    }
    const existing = runs.find((r) => r.year === y && r.month === m);
    if (existing) {
      selectRun(existing.id);
      return;
    }
    goYearMonth(y, m);
  }

  async function openOrCreateMonth(year: number, month: number) {
    if (!canCalc) return;
    const existing = runs.find((r) => r.year === year && r.month === month);
    if (existing) {
      selectRun(existing.id);
      flash(t('payroll.exists'));
      return;
    }
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await runSql(
      `INSERT INTO payroll_runs (id, year, month, status, created_at, updated_at, is_deleted, is_synced)
       VALUES (?, ?, ?, 'draft', ?, ?, 0, 0)`,
      [id, year, month, now, now],
    );
    await reloadRuns();
    go({ page: 'payroll', runId: id, workerId: focusWorkerId });
    flash(t('payroll.monthOpened'));
  }

  const focusedSlip = focusWorkerId
    ? slips.find((s) => s.employee_id === focusWorkerId) ?? null
    : null;
  const lastWorkerId = typeof nav.workerId === 'string' && nav.workerId ? nav.workerId : null;
  const selectedSlipId =
    focusedSlip?.id ??
    (lastWorkerId ? (slips.find((s) => s.employee_id === lastWorkerId)?.id ?? null) : null);

  function focusSlip(s: SlipRow) {
    go({ page: 'payroll', runId, workerId: s.employee_id });
  }

  function openSlip(s: SlipRow) {
    // Keep the opened worker highlighted in this list.
    go({ page: 'payroll', runId, workerId: s.employee_id });
    void openSlipWindow(go, { runId, payslipId: s.id, workerId: s.employee_id });
  }

  function adjFieldValue(
    s: SlipRow,
    field: keyof SlipListAdjDraft,
    stored: number | null | undefined,
  ): number {
    const d = adjDraft[s.id];
    if (d && Object.prototype.hasOwnProperty.call(d, field)) {
      return d[field]!;
    }
    return parseDa(stored);
  }

  function patchAdjDraft(slipId: string, patch: SlipListAdjDraft) {
    setAdjDraft((prev) => ({
      ...prev,
      [slipId]: { ...prev[slipId], ...patch },
    }));
    setAdjDirty(true);
  }

  /** Persist pending list adj edits to payslips before calc. */
  async function flushAdjDrafts() {
    const entries = Object.entries(adjDraft);
    if (entries.length === 0) return;
    const now = new Date().toISOString();
    for (const [slipId, draft] of entries) {
      const slip = slips.find((s) => s.id === slipId);
      if (!slip) continue;
      const absence =
        draft.absence_days != null ? Math.max(0, draft.absence_days) : parseDa(slip.absence_days);
      const os =
        draft.oeuvre_social_da != null
          ? Math.max(0, draft.oeuvre_social_da)
          : parseDa(slip.oeuvre_social_da);
      const monthly =
        draft.other_deduction_da != null
          ? Math.max(0, draft.other_deduction_da)
          : parseDa(slip.other_deduction_da);
      await runSql(
        `UPDATE payslips SET absence_days=?, oeuvre_social_da=?, other_deduction_da=?,
          updated_at=?, is_synced=0 WHERE id=? AND is_deleted=0`,
        [absence, os, monthly, now, slipId],
      );
      scheduleAfterMutation('payslips', slipId);
    }
  }

  async function loadAdjForEmployee(employeeId: string): Promise<SlipAdj> {
    const existingAdj = await queryAll<SlipAdj>(
      `SELECT absence_days, mutuelle_da, oeuvre_social_da, other_deduction_da, monthly_ded_prior_year_da
       FROM payslips WHERE run_id=? AND employee_id=? AND is_deleted=0 LIMIT 1`,
      [runId, employeeId],
    );
    const adj = slipAdjFromRow(existingAdj[0]);
    if (
      adj.monthly_ded_prior_year_da <= 0 &&
      current &&
      current.month === 1
    ) {
      adj.monthly_ded_prior_year_da = await loadMonthlyDedPriorYearDa(
        employeeId,
        current.year,
        current.month,
      );
    }
    return adj;
  }

  /** Recalc one employee already on the month (after jours / focused updates). */
  async function recalcEmployeeSlip(
    employeeId: string,
    year: number,
    month: number,
    now: string,
  ): Promise<boolean> {
    const worker = await loadWorkerForCalc(employeeId);
    if (!worker || !isActiveForPayroll(worker)) return false;
    const adj = await loadAdjForEmployee(employeeId);
    const rend = await loadRendementMensuel(employeeId, year, month);
    const calc = calcForWorker(worker, adj, { rendementMensuel: rend });
    const slipId = await persistPayslipCalc(runId, employeeId, calc, adj, now);
    return slipId != null;
  }

  /**
   * Dev helper: copy œuvre sociale (دين أعمال اجتماعية) from a past month
   * onto the people currently shown in this month's list, then recalc them.
   */
  async function copySocialDebtFromMonth() {
    if (!showDevTools || !canCalc || !runId || !current || immutable || calcBusy) return;
    if (!devCopySourceRunId || devCopySourceRunId === runId) {
      flash(t('payroll.copySocialNeedMonth'), 'error');
      return;
    }
    setCalcBusy(true);
    await new Promise<void>((r) => setTimeout(r, 0));
    try {
      const src = await queryAll<{ employee_id: string; oeuvre_social_da: number | null }>(
        `SELECT employee_id, oeuvre_social_da
         FROM payslips WHERE run_id=? AND is_deleted=0`,
        [devCopySourceRunId],
      );
      const byEmp = new Map(src.map((r) => [r.employee_id, parseDa(r.oeuvre_social_da)]));
      const targets = displaySlips.filter((s) => byEmp.has(s.employee_id));
      const now = new Date().toISOString();
      let n = 0;
      for (const slip of targets) {
        const amount = byEmp.get(slip.employee_id) ?? 0;
        await runSql(
          `UPDATE payslips SET oeuvre_social_da=?, updated_at=?, is_synced=0
           WHERE id=? AND is_deleted=0`,
          [amount, now, slip.id],
        );
        scheduleAfterMutation('payslips', slip.id);
        if (await recalcEmployeeSlip(slip.employee_id, current.year, current.month, now)) {
          n += 1;
        }
      }
      setAdjDraft({});
      setAdjDirty(false);
      await reloadSlips(runId);
      flash(
        n > 0
          ? t('payroll.copySocialDone', { count: n })
          : t('payroll.copySocialNone'),
        n > 0 ? 'ok' : 'error',
      );
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setCalcBusy(false);
    }
  }

  /**
   * Dev helper: copy absence days (أيام الغياب) from a past month
   * onto the people currently shown in this month's list, then recalc them.
   */
  async function copyAbsenceDaysFromMonth() {
    if (!showDevTools || !canCalc || !runId || !current || immutable || calcBusy) return;
    if (!devCopySourceRunId || devCopySourceRunId === runId) {
      flash(t('payroll.copySocialNeedMonth'), 'error');
      return;
    }
    setCalcBusy(true);
    await new Promise<void>((r) => setTimeout(r, 0));
    try {
      const src = await queryAll<{ employee_id: string; absence_days: number | null }>(
        `SELECT employee_id, absence_days
         FROM payslips WHERE run_id=? AND is_deleted=0`,
        [devCopySourceRunId],
      );
      const byEmp = new Map(src.map((r) => [r.employee_id, Math.max(0, parseDa(r.absence_days))]));
      const targets = displaySlips.filter((s) => byEmp.has(s.employee_id));
      const now = new Date().toISOString();
      let n = 0;
      for (const slip of targets) {
        const days = byEmp.get(slip.employee_id) ?? 0;
        await runSql(
          `UPDATE payslips SET absence_days=?, updated_at=?, is_synced=0
           WHERE id=? AND is_deleted=0`,
          [days, now, slip.id],
        );
        scheduleAfterMutation('payslips', slip.id);
        if (await recalcEmployeeSlip(slip.employee_id, current.year, current.month, now)) {
          n += 1;
        }
      }
      setAdjDraft({});
      setAdjDirty(false);
      await reloadSlips(runId);
      flash(
        n > 0
          ? t('payroll.copyAbsenceDone', { count: n })
          : t('payroll.copyAbsenceNone'),
        n > 0 ? 'ok' : 'error',
      );
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setCalcBusy(false);
    }
  }

  async function calculateDraft() {
    if (!canCalc || !runId || !current || immutable || calcBusy) return;
    if (current.status !== 'draft' && current.status !== 'calculated') {
      flash(t('payroll.calcDraftOnly'), 'error');
      return;
    }
    setCalcBusy(true);
    // Let the busy label paint before heavy DB/crypto work.
    await new Promise<void>((r) => setTimeout(r, 0));
    try {
      const dirtySlipIds = Object.keys(adjDraft);
      const wasPartialRecalc = dirtySlipIds.length > 0;
      await flushAdjDrafts();
      const now = new Date().toISOString();

      if (wasPartialRecalc) {
        // Only recalculate slips whose list fields changed — not the whole roster.
        let n = 0;
        for (const slipId of dirtySlipIds) {
          const slip = slips.find((s) => s.id === slipId);
          if (!slip) continue;
          if (await recalcEmployeeSlip(slip.employee_id, current.year, current.month, now)) {
            n += 1;
          }
        }
        if (current.status === 'draft') {
          await runSql(`UPDATE payroll_runs SET status='calculated', updated_at=? WHERE id=?`, [
            now,
            runId,
          ]);
          await reloadRuns();
        }
        await reloadSlips(runId);
        flash(
          n > 0 ? t('payroll.recalcChangedDone', { count: n }) : t('payroll.recalcChangedNone'),
          n > 0 ? 'ok' : 'error',
        );
        return;
      }

      // Month membership = non-deleted payslips. Full calc must not re-add removed workers.
      const monthMembers = await queryAll<{ employee_id: string }>(
        `SELECT employee_id FROM payslips WHERE run_id=? AND is_deleted=0`,
        [runId],
      );
      const memberIds = new Set(monthMembers.map((m) => m.employee_id));
      const workersRaw = (
        await queryAll(
          `${WORKER_CALC_SELECT_SQL}
           ${WORKER_CALC_FROM_SQL}
           WHERE e.is_deleted=0 AND IFNULL(e.status_code,'1')='1'`,
        )
      ).map(mapWorkerCalcRow);
      const activeWorkers = workersRaw.filter(isActiveForPayroll);
      // Empty month → first fill from the full active roster. List filters stay view-only.
      const workers =
        memberIds.size === 0
          ? activeWorkers
          : activeWorkers.filter((w) => memberIds.has(w.id));
      for (const w of workers) {
        const adj = await loadAdjForEmployee(w.id);
        const rend = await loadRendementMensuel(w.id, current.year, current.month);
        const calc = calcForWorker(w, adj, { rendementMensuel: rend });
        await persistPayslipCalc(runId, w.id, calc, adj, now);
      }
      await runSql(`UPDATE payroll_runs SET status='calculated', updated_at=? WHERE id=?`, [
        now,
        runId,
      ]);
      await reloadRuns();
      await reloadSlips(runId);
      flash(t('payroll.calculated'));
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setCalcBusy(false);
    }
  }

  async function createFocusedSlip() {
    if (!canCalc || !runId || !focusWorkerId || !current || immutable) return;
    try {
      const worker = await loadWorkerForCalc(focusWorkerId);
      if (!worker) {
        flash(t('payroll.workerMissing'), 'error');
        return;
      }
      const adj0 = emptySlipAdj();
      if (current.month === 1) {
        adj0.monthly_ded_prior_year_da = await loadMonthlyDedPriorYearDa(
          focusWorkerId,
          current.year,
          current.month,
        );
      }
      const rend = await loadRendementMensuel(focusWorkerId, current.year, current.month);
      const calc = calcForWorker(worker, adj0, { rendementMensuel: rend });
      const slipId = await persistPayslipCalc(runId, focusWorkerId, calc, adj0, undefined, {
        reviveDeleted: true,
      });
      if (!slipId) {
        flash(t('payroll.workerMissing'), 'error');
        return;
      }
      if (current.status === 'draft') {
        await runSql(`UPDATE payroll_runs SET status='calculated', updated_at=? WHERE id=?`, [
          new Date().toISOString(),
          runId,
        ]);
        await reloadRuns();
      }
      await reloadSlips(runId);
      void openSlipWindow(go, { runId, payslipId: slipId, workerId: focusWorkerId });
      flash(t('payroll.slipCreated'));
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    }
  }

  const filteredAddCandidates = useMemo(
    () =>
      addCandidates.filter((c) =>
        matchesWorkerSearch(
          deferredAddSearch,
          c.matricule,
          c.last_name_ar,
          c.first_name_ar,
          c.last_name_fr,
          c.first_name_fr,
        ),
      ),
    [addCandidates, deferredAddSearch],
  );

  const addSelectedCount = Object.values(addSelected).filter(Boolean).length;

  async function openAddToMonth(targetRunId?: string) {
    const rid = targetRunId ?? runId;
    if (!canCalc) return;
    if (!targetRunId && current && immutable) return;
    const raw = rid
      ? await queryAll<
          AddCandidate & { status_code: string | null; career_state: string | null }
        >(
          `SELECT e.id, e.matricule, e.last_name_ar, e.first_name_ar, e.last_name_fr, e.first_name_fr,
                  e.status_code, e.career_state
           FROM employees e
           WHERE e.is_deleted=0 AND IFNULL(e.status_code,'1')='1'
             AND e.id NOT IN (
               SELECT p.employee_id FROM payslips p
               WHERE p.run_id=? AND p.is_deleted=0
             )
           ORDER BY e.last_name_ar, e.first_name_ar`,
          [rid],
        )
      : await queryAll<
          AddCandidate & { status_code: string | null; career_state: string | null }
        >(
          `SELECT e.id, e.matricule, e.last_name_ar, e.first_name_ar, e.last_name_fr, e.first_name_fr,
                  e.status_code, e.career_state
           FROM employees e
           WHERE e.is_deleted=0 AND IFNULL(e.status_code,'1')='1'
           ORDER BY e.last_name_ar, e.first_name_ar`,
        );
    const candidates = raw.filter(isActiveForPayroll);
    setAddCandidates(candidates);
    setAddSelected({});
    setAddSearch('');
    setAddOpen(true);
  }

  async function confirmAddToMonth() {
    if (!canCalc || (current && immutable) || addBusy) return;
    const ids = Object.entries(addSelected)
      .filter(([, on]) => on)
      .map(([id]) => id);
    if (ids.length === 0) {
      flash(t('payroll.addNeedSelect'), 'error');
      return;
    }
    setAddBusy(true);
    try {
      const adj0 = emptySlipAdj();
      const now = new Date().toISOString();
      let targetRunId = runId;
      const targetYear = current?.year ?? viewYear;
      const targetMonth = current?.month ?? viewMonth;
      let targetStatus = current?.status ?? 'draft';
      let openedNow = false;

      if (!targetRunId || !current) {
        const existing = runs.find((r) => r.year === targetYear && r.month === targetMonth);
        if (existing) {
          targetRunId = existing.id;
          targetStatus = existing.status;
        } else {
          targetRunId = crypto.randomUUID();
          await runSql(
            `INSERT INTO payroll_runs (id, year, month, status, created_at, updated_at, is_deleted, is_synced)
             VALUES (?, ?, ?, 'draft', ?, ?, 0, 0)`,
            [targetRunId, targetYear, targetMonth, now, now],
          );
          targetStatus = 'draft';
          openedNow = true;
        }
      }

      let n = 0;
      for (const employeeId of ids) {
        const worker = await loadWorkerForCalc(employeeId);
        if (!worker || !isActiveForPayroll(worker)) continue;
        if (targetMonth === 1) {
          adj0.monthly_ded_prior_year_da = await loadMonthlyDedPriorYearDa(
            employeeId,
            targetYear,
            targetMonth,
          );
        } else {
          adj0.monthly_ded_prior_year_da = 0;
        }
        const rend = await loadRendementMensuel(employeeId, targetYear, targetMonth);
        const calc = calcForWorker(worker, adj0, { rendementMensuel: rend });
        const slipId = await persistPayslipCalc(targetRunId, employeeId, calc, adj0, now, {
          reviveDeleted: true,
        });
        if (slipId) n += 1;
      }
      if (targetStatus === 'draft' && n > 0) {
        await runSql(`UPDATE payroll_runs SET status='calculated', updated_at=? WHERE id=?`, [
          now,
          targetRunId,
        ]);
      }
      if (openedNow || (targetStatus === 'draft' && n > 0)) {
        await reloadRuns();
      }
      if (openedNow) {
        go({ page: 'payroll', runId: targetRunId, workerId: focusWorkerId });
      }
      await reloadSlips(targetRunId);
      setAddOpen(false);
      flash(t('payroll.addDone', { count: n }));
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setAddBusy(false);
    }
  }

  async function removeFromMonth(slipId: string) {
    if (!canCalc || !runId || !current || immutable) return;
    const now = new Date().toISOString();
    const lineIds = await queryAll<{ id: string }>(
      `SELECT id FROM payslip_lines WHERE payslip_id=? AND is_deleted=0`,
      [slipId],
    );
    await runSql(
      `UPDATE payslips SET is_deleted=1, updated_at=?, is_synced=0 WHERE id=? AND is_deleted=0`,
      [now, slipId],
    );
    await runSql(
      `UPDATE payslip_lines SET is_deleted=1, updated_at=?, is_synced=0 WHERE payslip_id=? AND is_deleted=0`,
      [now, slipId],
    );
    scheduleAfterMutation('payslips', slipId);
    for (const line of lineIds) {
      scheduleAfterMutation('payslip_lines', line.id);
    }
    setRemoveSlipId(null);
    await reloadSlips(runId);
    flash(t('payroll.removeDone'));
  }

  async function closeRun() {
    if (!canCalc || !runId || !current || immutable) return;
    await runSql(`UPDATE payroll_runs SET status='closed', updated_at=? WHERE id=?`, [
      new Date().toISOString(),
      runId,
    ]);
    setConfirmClose(false);
    await reloadRuns();
    try {
      const { backupClosedMonthDb } = await import('../admin/dbBackup');
      const snap = await backupClosedMonthDb(current.year, current.month);
      if (snap) {
        flash(`${t('payroll.closed')} — تم حفظ نسخة الأرشيف: ${snap.filename}`);
        return;
      }
    } catch {
      /* month is already closed; don't block on backup I/O */
    }
    flash(t('payroll.closed'));
  }

  /** Dev/advanced only: imported|closed → calculated so OS / jours / recalc work. */
  async function reopenRunForDev() {
    if (!showDevTools || !canCalc || !runId || !current || !immutable) return;
    const now = new Date().toISOString();
    await runSql(
      `UPDATE payroll_runs SET status='calculated', updated_at=?, is_synced=0 WHERE id=?`,
      [now, runId],
    );
    scheduleAfterMutation('payroll_runs', runId);
    closedMonthSlipsCache.delete(runId);
    setConfirmReopen(false);
    await reloadRuns();
    flash(t('payroll.reopenDevDone'));
  }

  function openReport(kind: PayrollReportKind) {
    openPayrollReport(kind, {
      initial: {
        year: viewYear,
        month: viewMonth,
        workerScope: listScope.workerScope,
        paymentChannel: listScope.paymentChannel,
      },
    });
  }

  return (
    <PageFrame
      title={t('payroll.workspaceTitle')}
      subtitle={t('payroll.subtitle')}
      tabs={<PaieWorkspaceTabs active="payroll" />}
      command={
        <CommandBar>
          <Button icon={Icons.prev}
            variant="secondary"
            className="!px-2"
            disabled={!prevRun && !current && !viewYear}
            title={t('payroll.prevMonth')}
            onClick={() => {
              if (prevRun) selectRun(prevRun.id);
              else shiftMonth(-1);
            }}
          >
            
          </Button>
          <ToolbarSelect
            className="!w-20"
            value={String(viewYear)}
            onChange={(e) => onYearChange(Number(e.target.value))}
            aria-label={t('common.year')}
          >
            {yearChoices.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </ToolbarSelect>
          <ToolbarSelect
            className="!w-44"
            value={String(viewMonth)}
            onChange={(e) => onMonthChange(Number(e.target.value))}
            aria-label={t('common.month')}
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
              const r = runs.find((x) => x.year === viewYear && x.month === m);
              return (
                <option key={m} value={m}>
                  {formatMonthOption(m, i18n.language)}
                  {r ? ` · ${payrollStatusLabel(r.status, t)}` : ''}
                </option>
              );
            })}
          </ToolbarSelect>
          <Button icon={Icons.next}
            variant="secondary"
            className="!px-2"
            disabled={!nextRun && !current && !viewYear}
            title={t('payroll.nextMonth')}
            onClick={() => {
              if (nextRun) selectRun(nextRun.id);
              else shiftMonth(1);
            }}
          >
            
          </Button>
          {canCalc &&
            (!runs.some((r) => r.year === viewYear && r.month === viewMonth) ? (
              <Button
                icon={Icons.add}
                variant="primary"
                onClick={() => void openOrCreateMonth(viewYear, viewMonth)}
              >
                {t('payroll.createMonth')}
              </Button>
            ) : current && current.status === 'calculated' ? (
              <Button
                icon={Icons.lock}
                variant="warning"
                onClick={() => setConfirmClose(true)}
              >
                {t('payroll.close')}
              </Button>
            ) : null)}
          {canCalc && (!current || !immutable) && (
            <Button
              icon={Icons.addWorker}
              variant="successOutline"
              className="shrink-0 whitespace-nowrap !h-auto min-h-7 py-1"
              onClick={() => void openAddToMonth()}
            >
              {t('payroll.addToMonth')}
            </Button>
          )}
          {!current && canCalc && (
            <span className="inline-flex h-7 items-center text-[13px] text-ink-muted">
              {viewYear}-{String(viewMonth).padStart(2, '0')} — {t('payroll.needCreateMonth')}
            </span>
          )}
          {showDevTools && canCalc && current && immutable && (
            <>
              <CommandSep />
              <Button icon={Icons.unlock}
                variant="warning"
                title={t('payroll.reopenDevHint')}
                onClick={() => setConfirmReopen(true)}
              >
                {t('payroll.reopenDev')}
              </Button>
            </>
          )}
          {showDevTools && canCalc && current && !immutable && (
            <>
              <CommandSep />
              <ToolbarSelect
                className="!w-36"
                value={devCopySourceRunId}
                onChange={(e) => setDevCopySourceRunId(e.target.value)}
                aria-label={t('payroll.copySocialMonth')}
                title={t('payroll.copyDevSourceHint')}
                disabled={calcBusy}
              >
                <option value="">{t('payroll.copySocialMonth')}</option>
                {runs
                  .filter((r) => r.id !== runId)
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.year}-{String(r.month).padStart(2, '0')}
                    </option>
                  ))}
              </ToolbarSelect>
              <Button icon={Icons.copy}
                variant="warning"
                disabled={calcBusy || !devCopySourceRunId}
                title={t('payroll.copySocialHint')}
                onClick={() => void copySocialDebtFromMonth()}
              >
                {t('payroll.copySocialApply')}
              </Button>
              <Button icon={Icons.copy}
                variant="warning"
                disabled={calcBusy || !devCopySourceRunId}
                title={t('payroll.copyAbsenceHint')}
                onClick={() => void copyAbsenceDaysFromMonth()}
              >
                {t('payroll.copyAbsenceApply')}
              </Button>
            </>
          )}
          <CommandSep />
          <ToolbarMenu
            icon={Icons.print}
            label={t('payroll.printMenu')}
            items={(() => {
              const byKind = new Map(
                PAYROLL_REPORTS.filter(
                  (r) =>
                    r.group === 'print' &&
                    !r.dossierOnly &&
                    (r.kind !== 'print-cnas-detail' || showCnasDetailReport()),
                ).map((r) => [r.kind, r]),
              );
              const groups: {
                id: string;
                labelKey: string;
                icon: typeof Icons.print;
                kinds: PayrollReportKind[];
              }[] = [
                {
                  id: 'print-grp-slips',
                  labelKey: 'payroll.printGroupSlips',
                  icon: Icons.print,
                  kinds: ['print-decompte', 'print-bulletin', 'print-bulletin-all', 'print-mandat'],
                },
                {
                  id: 'print-grp-lists',
                  labelKey: 'payroll.printGroupLists',
                  icon: Icons.reports,
                  kinds: [
                    'print-paie-list',
                    'print-paie-global',
                    'print-compte-emp',
                    'print-allocation',
                    'print-prelevements',
                  ],
                },
                {
                  id: 'print-grp-cnas',
                  labelKey: 'payroll.printGroupCnas',
                  icon: Icons.declarations,
                  kinds: ['print-cnas', 'print-cnas-detail', 'print-cos'],
                },
                {
                  id: 'print-grp-tresor',
                  labelKey: 'payroll.printGroupTresor',
                  icon: Icons.tresor,
                  kinds: ['print-tresor-avis', 'print-tresor-sosial', 'print-tresor-cnas25'],
                },
              ];
              return groups.flatMap((grp) => {
                const submenu = grp.kinds
                  .map((k) => byKind.get(k))
                  .filter((r): r is NonNullable<typeof r> => r != null)
                  .map((r) => ({
                    id: r.kind,
                    label: t(r.labelKey),
                    hint: r.code,
                    onClick: () => openReport(r.kind),
                  }));
                if (submenu.length === 0) return [];
                return [
                  {
                    id: grp.id,
                    label: t(grp.labelKey),
                    icon: grp.icon,
                    submenu,
                  },
                ];
              });
            })()}
          />
          {canCalc && (
            <ToolbarMenu icon={Icons.export}
              label={t('payroll.exportMenu')}
              items={PAYROLL_REPORTS.filter((r) => r.group === 'export').map((r) => ({
                id: r.kind,
                label: t(r.labelKey),
                hint: r.code,
                onClick: () => openReport(r.kind),
              }))}
            />
          )}
          {focusWorkerId && !focusedSlip && canCalc && !immutable && runId && (
            <>
              <CommandSep />
              <Button icon={Icons.add} variant="successOutline" onClick={() => void createFocusedSlip()}>
                {t('payroll.createSlip')}
              </Button>
            </>
          )}
          {canAccess('payroll-tresor') && (
            <>
              <CommandSep />
              <Button
                icon={Icons.tresor}
                variant="secondary"
                className="shrink-0 whitespace-nowrap !h-auto min-h-7 py-1"
                onClick={() => go({ page: 'payroll-tresor' })}
              >
                {t('menu.openTresorDossier')}
              </Button>
            </>
          )}
          {canCalc && (
            <>
              <CommandSep />
              <Button icon={Icons.calculate}
                variant="primary"
                disabled={immutable || !runId || !current || calcBusy}
                onClick={() => void calculateDraft()}
              >
                {calcBusy
                  ? t('common.loading')
                  : adjDirty
                    ? t('payroll.recalcChanged')
                    : t('payroll.calculate')}
              </Button>
            </>
          )}
          {focusWorkerId && (
            <>
              <CommandSep />
              <Button icon={Icons.clear}
                variant="warning"
                onClick={() => go({ page: 'payroll', runId, workerId: null })}
              >
                {t('payroll.clearFocus')}
              </Button>
            </>
          )}
        </CommandBar>
      }
    >
      <PendingPayBanner refreshKey={`${runId}|${detailRefreshTick}`} />
      {focusWorkerId && runId && !focusedSlip && (
        <p className="mb-2 flex flex-wrap items-center gap-2 rounded-sm border border-strong bg-[var(--warning-soft)] px-2 py-1.5 text-[13px] font-medium text-[var(--warning)]">
          <span className="flex-1">{t('payroll.noSlipForWorker')}</span>
          <Button icon={Icons.clear}
            variant="warning"
            onClick={() => go({ page: 'payroll', runId, workerId: null })}
          >
            {t('payroll.clearFocus')}
          </Button>
        </p>
      )}
      {current && slips.length === 0 && (
        <p className="mb-2 flex flex-wrap items-center gap-2 rounded-sm border border-strong bg-navy-softBg px-2 py-1.5 text-[13px] text-ink-secondary">
          <span className="flex-1">
            {immutable ? t('payroll.emptyImmutable') : t('payroll.emptyHint')}
          </span>
          {!immutable && canCalc && (
            <>
              <Button icon={Icons.calculate}
                variant="primary"
                disabled={!runId || calcBusy}
                onClick={() => void calculateDraft()}
              >
                {calcBusy ? t('common.loading') : t('payroll.calculate')}
              </Button>
              <Button icon={Icons.add}
                variant="successOutline"
                disabled={!runId}
                onClick={() => void openAddToMonth()}
              >
                {t('payroll.addToMonth')}
              </Button>
            </>
          )}
        </p>
      )}
      <DataGrid
        rows={displaySlips}
        selectedId={selectedSlipId}
        rowNumbers
        toolbar={
          <GridFilterBar>
            <FilterSearch
              placeholder={t('common.searchWorker')}
              value={search}
              onChange={setSearch}
            />
            <SegmentedFilter<WorkerScope>
              label={t('payroll.scopeWorker')}
              value={listScope.workerScope}
              onChange={(v) => setListScope({ ...listScope, workerScope: v })}
              options={[
                { value: 'all', label: t('payroll.scopeAll') },
                { value: 'titulaire', label: t('personnel.typeTitulaire') },
                { value: 'contractuel', label: t('personnel.typeContractuel') },
              ]}
            />
            <SegmentedFilter<PaymentChannelFilter>
              label={t('payroll.scopePayment')}
              value={listScope.paymentChannel}
              onChange={(v) => setListScope({ ...listScope, paymentChannel: v })}
              options={[
                { value: 'all', label: t('payroll.scopePayAll') },
                ...PAYMENT_CHANNEL_FILTERS.map((c) => {
                  const k = c === 'BANKS' ? 'Banks' : c === 'TRESOR' ? 'Tresor' : 'Ccp';
                  return {
                    value: c,
                    label: t(`payroll.channelShort${k}`),
                    title: t(`payroll.channel${k}`),
                  };
                }),
              ]}
            />
            <FilterCount
              label={t('common.rowsShown')}
              shown={displaySlips.length}
              total={scopedSlips.length}
            />
          </GridFilterBar>
        }
        empty={
          focusWorkerId && !focusedSlip
            ? t('payroll.noSlipForWorker')
            : current
              ? t('payroll.emptyHint')
              : t('payroll.empty')
        }
        onSelect={focusSlip}
        columns={[
          {
            key: 'mat',
            header: t('personnel.colMatricule'),
            width: '100px',
            className: 'font-mono',
            cell: (s) => s.matricule,
          },
          {
            key: 'name',
            header: t('personnel.colName'),
            cell: (s) => (
              <span className="font-semibold">{`${s.last_name_ar ?? ''} ${s.first_name_ar ?? ''}`}</span>
            ),
          },
          {
            key: 'jours',
            header: t('payroll.colJours'),
            width: '72px',
            stopRowClick: true,
            cell: (s) =>
              canCalc && !immutable ? (
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  className="desk-control h-6 w-14 px-1 text-end font-mono text-[13px]"
                  value={adjFieldValue(s, 'absence_days', s.absence_days)}
                  title={t('payroll.absenceDays')}
                  onChange={(e) =>
                    patchAdjDraft(s.id, { absence_days: Math.max(0, Number(e.target.value)) })
                  }
                />
              ) : (
                <span className="font-mono text-ink-muted">{parseDa(s.absence_days)}</span>
              ),
          },
          {
            key: 'os',
            header: t('payroll.colOeuvreSocial'),
            width: '88px',
            stopRowClick: true,
            cell: (s) =>
              canCalc && !immutable ? (
                <input
                  type="number"
                  min={0}
                  step={0.01}
                  className="desk-control h-6 w-[5.25rem] px-1 text-end font-mono text-[13px]"
                  value={adjFieldValue(s, 'oeuvre_social_da', s.oeuvre_social_da)}
                  title={t('payroll.oeuvreSocial')}
                  onChange={(e) =>
                    patchAdjDraft(s.id, {
                      oeuvre_social_da: Math.max(0, Number(e.target.value)),
                    })
                  }
                />
              ) : (
                <span className="font-mono text-ink-muted">
                  {parseDa(s.oeuvre_social_da)}
                </span>
              ),
          },
          {
            key: 'monthlyDed',
            header: t('payroll.colMonthlyDed'),
            width: '88px',
            stopRowClick: true,
            cell: (s) =>
              canCalc && !immutable ? (
                <input
                  type="number"
                  min={0}
                  step={0.01}
                  className="desk-control h-6 w-[5.25rem] px-1 text-end font-mono text-[13px]"
                  value={adjFieldValue(s, 'other_deduction_da', s.other_deduction_da)}
                  title={t('payroll.monthlyDedCurrent')}
                  onChange={(e) =>
                    patchAdjDraft(s.id, {
                      other_deduction_da: Math.max(0, Number(e.target.value)),
                    })
                  }
                />
              ) : (
                <span className="font-mono text-ink-muted">
                  {parseDa(s.other_deduction_da)}
                </span>
              ),
          },
          {
            key: 'gross',
            header: t('payroll.gross'),
            width: '100px',
            className: 'font-mono',
            cell: (s) => s.gross_enc ?? '—',
          },
          {
            key: 'net',
            header: t('payroll.net'),
            width: '90px',
            className: 'font-mono font-semibold',
            cell: (s) => s.net_enc ?? '—',
          },
          {
            key: 'open',
            header: t('common.open'),
            width: '72px',
            stopRowClick: true,
            cell: (s) => (
              <Button icon={Icons.open} variant="link" onClick={() => openSlip(s)}>
                {t('common.open')}
              </Button>
            ),
          },
          ...(canCalc && !immutable
            ? [
                {
                  key: 'rm',
                  header: t('payroll.removeFromMonth'),
                  width: '110px',
                  stopRowClick: true as const,
                  cell: (s: SlipRow) => (
                    <Button icon={Icons.delete}
                      variant="dangerOutline"
                      className="!px-2"
                      onClick={() => setRemoveSlipId(s.id)}
                    >
                      {t('common.delete')}
                    </Button>
                  ),
                },
              ]
            : []),
          {
            key: 'quickEdit',
            header: t('personnel.editFile'),
            width: '104px',
            stopRowClick: true,
            cell: (s) => (
              <Button
                icon={Icons.edit}
                variant="secondary"
                className="!px-2 whitespace-nowrap"
                onClick={() => void openWorkerQuickWindow(go, { workerId: s.employee_id, runId })}
              >
                {t('common.edit')}
              </Button>
            ),
          },
          ...(focusWorkerId
            ? [
                {
                  key: 'focus',
                  header: t('payroll.clearFocus'),
                  width: '110px',
                  stopRowClick: true as const,
                  cell: (s: SlipRow) =>
                    s.employee_id === focusWorkerId ? (
                      <Button icon={Icons.clear}
                        variant="warning"
                        className="!px-2"
                        onClick={() => go({ page: 'payroll', runId, workerId: null })}
                      >
                        {t('payroll.clearFocus')}
                      </Button>
                    ) : (
                      <span className="text-ink-muted">—</span>
                    ),
                },
              ]
            : []),
        ]}
      />
      <ConfirmDialog
        open={confirmClose}
        title={t('payroll.close')}
        message={t('payroll.closeConfirm')}
        danger
        confirmLabel={t('common.close')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setConfirmClose(false)}
        onConfirm={() => void closeRun()}
      />
      <ConfirmDialog
        open={confirmReopen}
        title={t('payroll.reopenDev')}
        message={t('payroll.reopenDevConfirm')}
        danger
        confirmLabel={t('payroll.reopenDev')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setConfirmReopen(false)}
        onConfirm={() => void reopenRunForDev()}
      />
      <ConfirmDialog
        open={!!removeSlipId}
        title={t('payroll.removeFromMonth')}
        message={t('payroll.removeConfirm')}
        danger
        confirmLabel={t('payroll.removeFromMonth')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setRemoveSlipId(null)}
        onConfirm={() => removeSlipId && void removeFromMonth(removeSlipId)}
      />
      <Dialog
        open={addOpen}
        title={t('payroll.addToMonth')}
        wide
        onClose={() => {
          if (!addBusy) setAddOpen(false);
        }}
        footer={
          <>
            <Button icon={Icons.cancel}
              variant="secondary"
              disabled={addBusy}
              onClick={() => setAddOpen(false)}
            >
              {t('common.cancel')}
            </Button>
            <Button icon={Icons.add}
              variant="successOutline"
              disabled={addBusy || addSelectedCount === 0}
              onClick={() => void confirmAddToMonth()}
            >
              {addBusy
                ? t('common.loading')
                : t('payroll.addConfirm', { count: addSelectedCount })}
            </Button>
          </>
        }
      >
        <p className="mb-2 text-[13px] text-ink-muted">{t('payroll.addHelp')}</p>
        <TextField
          label={t('common.searchWorker')}
          value={addSearch}
          onChange={(e) => setAddSearch(e.target.value)}
        />
        {filteredAddCandidates.length === 0 ? (
          <p className="mt-2 text-ink-muted">{t('payroll.addEmpty')}</p>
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
              <span className="text-[12px] text-ink-muted">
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
                        <span className="font-mono text-[13px]">{c.matricule ?? '—'}</span>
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

export function PayslipDetailPage() {
  const { t, i18n } = useTranslation();
  const { flash } = useFlash();
  const { nav, go, hasRole } = useAuth();
  const canEdit = hasRole('accountant', 'admin');
  const [lines, setLines] = useState<
    {
      id: string;
      code: string;
      label_ar: string | null;
      label_fr: string | null;
      line_kind: string;
      amount_enc: string;
    }[]
  >([]);
  const [meta, setMeta] = useState<{
    net_enc: string | null;
    gross_enc: string | null;
    run_status: string | null;
    run_id: string | null;
    year: number | null;
    month: number | null;
    employee_id: string | null;
    matricule: string | null;
    last_name_ar: string | null;
    first_name_ar: string | null;
    absence_days: number | null;
    mutuelle_da: number | null;
    oeuvre_social_da: number | null;
    other_deduction_da: number | null;
    monthly_ded_prior_year_da?: number | null;
    children_count?: number | null;
    children_over_10?: number | null;
    echelon?: number | null;
    echelon_index?: number | null;
  } | null>(null);
  const [workerMonths, setWorkerMonths] = useState<
    { run_id: string; payslip_id: string; year: number; month: number; status: string }[]
  >([]);
  const [allRuns, setAllRuns] = useState<RunRow[]>([]);
  const [adj, setAdj] = useState<SlipAdj>(emptySlipAdj);
  const [busy, setBusy] = useState(false);
  const [printLocale, setPrintLocale] = useState<DocumentLocale>(() => loadPrintLocale('ar'));
  const [emptyMonth, setEmptyMonth] = useState<{
    runId: string;
    year: number;
    month: number;
    status: string;
  } | null>(null);

  const immutable = meta?.run_status === 'imported' || meta?.run_status === 'closed';
  const workerId = meta?.employee_id ?? (typeof nav.workerId === 'string' ? nav.workerId : null);

  useEffect(() => {
    if (!meta?.matricule) return;
    const name = `${meta.last_name_ar ?? ''} ${meta.first_name_ar ?? ''}`.trim();
    const period =
      meta.year && meta.month ? ` · ${meta.year}-${String(meta.month).padStart(2, '0')}` : '';
    void setDetailWindowTitle(`${meta.matricule} — ${name}${period}`);
  }, [meta?.matricule, meta?.last_name_ar, meta?.first_name_ar, meta?.year, meta?.month]);

  async function loadWorkerMonthIndex(employeeId: string) {
    const rows = await queryAll<{
      run_id: string;
      payslip_id: string;
      year: number;
      month: number;
      status: string;
    }>(
      `SELECT r.id AS run_id, p.id AS payslip_id, r.year, r.month, r.status
       FROM payslips p
       JOIN payroll_runs r ON r.id = p.run_id
       WHERE p.employee_id=? AND p.is_deleted=0 AND r.is_deleted=0
       ORDER BY r.year DESC, r.month DESC`,
      [employeeId],
    );
    setWorkerMonths(rows);
    setAllRuns(
      await queryAll<RunRow>(
        `SELECT id, year, month, status FROM payroll_runs WHERE is_deleted=0
         ORDER BY year DESC, month DESC`,
      ),
    );
  }

  async function reloadSlip(payslipId: string) {
    setEmptyMonth(null);
    const m = await queryAll<{
      net_enc: string | null;
      gross_enc: string | null;
      run_status: string | null;
      run_id: string | null;
      year: number | null;
      month: number | null;
      employee_id: string | null;
      matricule: string | null;
      last_name_ar: string | null;
      first_name_ar: string | null;
      absence_days: number | null;
      mutuelle_da: number | null;
      oeuvre_social_da: number | null;
      other_deduction_da: number | null;
      monthly_ded_prior_year_da: number | null;
      children_count: number | null;
      children_over_10: number | null;
      echelon: number | null;
      echelon_index: number | null;
    }>(
      `SELECT p.net_enc, p.gross_enc, p.employee_id, p.run_id,
              p.absence_days, p.mutuelle_da, p.oeuvre_social_da, p.other_deduction_da,
              p.monthly_ded_prior_year_da,
              r.status AS run_status, r.year, r.month,
              e.matricule, e.last_name_ar, e.first_name_ar,
              COALESCE(snap.children_count, e.children_count, 0) AS children_count,
              COALESCE(snap.children_over_10, e.children_over_10, 0) AS children_over_10,
              COALESCE(snap.echelon, (SELECT ec.echelon FROM employee_career ec WHERE ec.employee_id = e.id AND ec.is_deleted = 0 ORDER BY ec.effective_from DESC LIMIT 1)) AS echelon,
              COALESCE(snap.echelon_index, (SELECT ec.echelon_index FROM employee_career ec WHERE ec.employee_id = e.id AND ec.is_deleted = 0 ORDER BY ec.effective_from DESC LIMIT 1)) AS echelon_index
       FROM payslips p
       JOIN payroll_runs r ON r.id = p.run_id
       JOIN employees e ON e.id = p.employee_id
       LEFT JOIN employee_payroll_snapshot snap ON snap.employee_id = e.id AND snap.is_deleted = 0
       WHERE p.id=?`,
      [payslipId],
    );
    const row = m[0] ?? null;
    if (row) {
      row.net_enc = await decodeFieldValue(row.net_enc);
      row.gross_enc = await decodeFieldValue(row.gross_enc);
    }
    setMeta(row);
    if (row) {
      let next = slipAdjFromRow(row);
      if (next.monthly_ded_prior_year_da <= 0 && row.month === 1 && row.employee_id) {
        next = {
          ...next,
          monthly_ded_prior_year_da: await loadMonthlyDedPriorYearDa(
            row.employee_id,
            row.year ?? new Date().getFullYear(),
            row.month ?? 1,
          ),
        };
      }
      setAdj(next);
      if (row.employee_id) await loadWorkerMonthIndex(row.employee_id);
    }
    const raw = await queryAll<{
      code: string;
      label_ar: string | null;
      label_fr: string | null;
      line_kind: string;
      amount_enc: string;
      sort_order: number;
    }>(
      `SELECT code, label_ar, label_fr, line_kind, amount_enc, sort_order
       FROM payslip_lines WHERE payslip_id=? AND is_deleted=0 ORDER BY sort_order`,
      [payslipId],
    );
    const revealed = await Promise.all(
      raw.map(async (l, i) => ({
        ...l,
        id: `${l.code}-${i}`,
        amount_enc: await decodeFieldValue(l.amount_enc),
      })),
    );
    setLines(revealed);
  }

  useEffect(() => {
    if (!nav.payslipId) return;
    void reloadSlip(nav.payslipId);
  }, [nav.payslipId]);

  // Keep allRuns fresh when landing without a slip (empty month view)
  useEffect(() => {
    if (nav.payslipId || !workerId) return;
    void loadWorkerMonthIndex(workerId);
  }, [nav.runId, nav.payslipId, workerId]);

  /** Navigate to this worker's slip for year/month — create run/slip if accountant. */
  async function goToMonth(year: number, month: number) {
    if (!workerId) return;
    setBusy(true);
        try {
      let run = allRuns.find((r) => r.year === year && r.month === month);
      if (!run) {
        const existing = await queryAll<RunRow>(
          `SELECT id, year, month, status FROM payroll_runs
           WHERE year=? AND month=? AND is_deleted=0 LIMIT 1`,
          [year, month],
        );
        run = existing[0];
      }
      if (!run) {
        if (!canEdit) {
          flash(t('payroll.noSlipThisMonth'), 'error');
          return;
        }
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        await runSql(
          `INSERT INTO payroll_runs (id, year, month, status, created_at, updated_at, is_deleted, is_synced)
           VALUES (?, ?, ?, 'draft', ?, ?, 0, 0)`,
          [id, year, month, now, now],
        );
        run = { id, year, month, status: 'draft' };
        setAllRuns((prev) => [run!, ...prev]);
        flash(t('payroll.monthOpened'));
      }

      const slips = await queryAll<{ id: string }>(
        `SELECT id FROM payslips WHERE run_id=? AND employee_id=? AND is_deleted=0 LIMIT 1`,
        [run.id, workerId],
      );
      if (slips[0]) {
        setEmptyMonth(null);
        go({
          page: 'payroll-slip',
          runId: run.id,
          payslipId: slips[0].id,
          workerId,
        });
        return;
      }

      // No slip yet — show empty state (omit payslipId so we don't reload the previous slip)
      setEmptyMonth({
        runId: run.id,
        year: run.year,
        month: run.month,
        status: run.status,
      });
      setMeta((prev) =>
        prev
          ? {
              ...prev,
              run_id: run.id,
              year: run.year,
              month: run.month,
              run_status: run.status,
              net_enc: null,
              gross_enc: null,
            }
          : {
              net_enc: null,
              gross_enc: null,
              run_status: run.status,
              run_id: run.id,
              year: run.year,
              month: run.month,
              employee_id: workerId,
              matricule: null,
              last_name_ar: null,
              first_name_ar: null,
              absence_days: 0,
              mutuelle_da: 0,
              oeuvre_social_da: 0,
              other_deduction_da: 0,
              monthly_ded_prior_year_da: 0,
            },
      );
      setLines([]);
      setAdj(emptySlipAdj());
      go({ page: 'payroll-slip', runId: run.id, payslipId: null, workerId });
      flash(t('payroll.noSlipThisMonth'), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function createSlipForEmptyMonth() {
    if (!canEdit || !workerId || !emptyMonth) return;
    if (emptyMonth.status === 'imported' || emptyMonth.status === 'closed') return;
    setBusy(true);
    try {
      const worker = await loadWorkerForCalc(workerId);
      if (!worker) {
        flash(t('payroll.workerMissing'), 'error');
        return;
      }
      const adj0 = emptySlipAdj();
      if (emptyMonth.month === 1) {
        adj0.monthly_ded_prior_year_da = await loadMonthlyDedPriorYearDa(
          workerId,
          emptyMonth.year,
          emptyMonth.month,
        );
      }
      const rend = await loadRendementMensuel(workerId, emptyMonth.year, emptyMonth.month);
      const calc = calcForWorker(worker, adj0, { rendementMensuel: rend });
      const slipId = await persistPayslipCalc(emptyMonth.runId, workerId, calc, adj0, undefined, {
        reviveDeleted: true,
      });
      if (!slipId) {
        flash(t('payroll.workerMissing'), 'error');
        return;
      }
      if (emptyMonth.status === 'draft') {
        await runSql(`UPDATE payroll_runs SET status='calculated', updated_at=? WHERE id=?`, [
          new Date().toISOString(),
          emptyMonth.runId,
        ]);
      }
      setEmptyMonth(null);
      go({
        page: 'payroll-slip',
        runId: emptyMonth.runId,
        payslipId: slipId,
        workerId,
      });
      flash(t('payroll.slipCreated'));
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  function shiftViewMonth(delta: number) {
    const y = emptyMonth?.year ?? meta?.year ?? new Date().getFullYear();
    const m = emptyMonth?.month ?? meta?.month ?? new Date().getMonth() + 1;
    let ny = y;
    let nm = m + delta;
    while (nm < 1) {
      nm += 12;
      ny -= 1;
    }
    while (nm > 12) {
      nm -= 12;
      ny += 1;
    }
    void goToMonth(ny, nm);
  }

  function onSlipYearChange(year: number) {
    const same = workerMonths.find((w) => w.year === year && w.month === viewMonth);
    if (same) {
      go({
        page: 'payroll-slip',
        runId: same.run_id,
        payslipId: same.payslip_id,
        workerId,
      });
      return;
    }
    const inYear = workerMonths
      .filter((w) => w.year === year)
      .sort((a, b) => b.month - a.month);
    if (inYear[0]) {
      go({
        page: 'payroll-slip',
        runId: inYear[0].run_id,
        payslipId: inYear[0].payslip_id,
        workerId,
      });
      return;
    }
    void goToMonth(year, viewMonth);
  }

  function onSlipMonthChange(month: number) {
    void goToMonth(viewYear, month);
  }

  async function printDecompte() {
    if (!meta?.employee_id || !meta.year || !meta.month || emptyMonth) return;
    setBusy(true);
    try {
      const worker = await loadWorkerForCalc(meta.employee_id);
      if (!worker) {
        flash(t('payroll.workerMissing'), 'error');
        return;
      }
      const rend = await loadRendementMensuel(meta.employee_id, meta.year, meta.month);
      const calc = calcForWorker(worker, adj, { rendementMensuel: rend });
      const org = await loadOrgHeader();
      const id = payslipPrintIdentity(worker, printLocale);
      const doc = buildDecompteDocument({
        calc,
        year: meta.year,
        month: meta.month,
        org,
        employee: {
          matricule: meta.matricule ?? '',
          fullName: `${meta.last_name_ar ?? ''} ${meta.first_name_ar ?? ''}`.trim(),
          gradeLabel: id.gradeLabel,
          categoryNo: id.categoryNo,
          indexPoints: id.baseIndex,
          functionLabel: id.posteLabel ?? id.gradeLabel,
          maritalStatus: id.maritalStatus,
          filiere: decompteVariantForFiliere(worker.filiere_code),
        },
      });
      const ok = await openDecomptePrint(doc, printLocale);
      if (!ok) {
        flash(t('payroll.printBlocked'), 'error');
        return;
      }
      flash(t('payroll.printOpened'));
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function printBulletin() {
    if (!meta?.employee_id || !meta.year || !meta.month || emptyMonth) return;
    setBusy(true);
    try {
      const worker = await loadWorkerForCalc(meta.employee_id);
      if (!worker) {
        flash(t('payroll.workerMissing'), 'error');
        return;
      }
      const rend = await loadRendementMensuel(meta.employee_id, meta.year, meta.month);
      const calc = calcForWorker(worker, adj, { rendementMensuel: rend });
      const org = await loadOrgHeader();
      const id = payslipPrintIdentity(worker, printLocale);
      const doc = buildBulletinDocument({
        calc,
        year: meta.year,
        month: meta.month,
        org,
        employee: {
          matricule: meta.matricule ?? '',
          fullName: `${meta.last_name_ar ?? ''} ${meta.first_name_ar ?? ''}`.trim(),
          maritalStatus: id.maritalStatus,
          childrenCount: id.childrenCount,
          gradeLabel: id.gradeLabel,
          posteLabel: id.posteLabel,
          postePoints: id.postePoints,
          categoryNo: id.categoryNo,
          baseIndex: id.baseIndex,
          echelon: id.echelon,
          echelonIndex: id.echelonIndex,
          paymentMethod: id.paymentMethod,
          bankAccount: await decodeFieldValue(worker.bank_account_enc ?? null),
        },
      });
      const ok = await openBulletinPrint(doc, printLocale);
      if (!ok) {
        flash(t('payroll.printBlocked'), 'error');
        return;
      }
      flash(t('payroll.printBulletinOpened'));
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function saveAdjustments() {
    if (!canEdit || !meta?.employee_id || !meta.run_id || immutable || emptyMonth) return;
    setBusy(true);
    try {
      const worker = await loadWorkerForCalc(meta.employee_id);
      if (!worker) {
        flash(t('payroll.workerMissing'), 'error');
        return;
      }
      const nextAdj: SlipAdj = {
        absence_days: Math.max(0, parseDa(adj.absence_days)),
        mutuelle_da: Math.max(0, parseDa(adj.mutuelle_da)),
        oeuvre_social_da: Math.max(0, parseDa(adj.oeuvre_social_da)),
        other_deduction_da: Math.max(0, parseDa(adj.other_deduction_da)),
        monthly_ded_prior_year_da: Math.max(0, parseDa(adj.monthly_ded_prior_year_da)),
      };
      const rend = await loadRendementMensuel(
        meta.employee_id,
        meta.year ?? new Date().getFullYear(),
        meta.month ?? 1,
      );
      const calc = calcForWorker(worker, nextAdj, { rendementMensuel: rend });
      const slipId = await persistPayslipCalc(meta.run_id, meta.employee_id, calc, nextAdj);
      if (!slipId) {
        flash(t('payroll.workerMissing'), 'error');
        return;
      }
      go({
        page: 'payroll-slip',
        runId: meta.run_id,
        payslipId: slipId,
        workerId: meta.employee_id,
      });
      await reloadSlip(slipId);
      flash(t('payroll.adjSaved'));
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  function isLegacyPriOrAnnualLine(code: string | null | undefined): boolean {
    const c = (code ?? '').trim().toUpperCase();
    if (!c) return false;
    if (c.startsWith('PRI_')) return true;
    if (/^BRUT[1-4]$/.test(c) || c === 'BRUT_AN') return true;
    if (/^SS[1-4]$/.test(c)) return true;
    if (/^RET[1-4]$/.test(c) || c === 'RET_AN') return true;
    return false;
  }

  function isPriNoteLine(code: string | null | undefined): boolean {
    return /^PRI_N[1-5]$/i.test((code ?? '').trim());
  }

  function isPriAmountLine(code: string | null | undefined): boolean {
    return /^PRI_A[1-5]$/i.test((code ?? '').trim());
  }

  const legacyLines = lines.filter((l) => isLegacyPriOrAnnualLine(l.code));
  const mainLines = lines.filter((l) => !isLegacyPriOrAnnualLine(l.code));
  const earnings = mainLines.filter((l) => l.line_kind === 'earning');
  const deductions = mainLines.filter((l) => l.line_kind === 'deduction');
  const infos = mainLines.filter((l) => l.line_kind === 'info');
  const nets = mainLines.filter((l) => l.line_kind === 'net');

  // Comptable quick summary by budget chapter (11 / 12 / 13 / 15).
  const chapterSums = (() => {
    let ch11 = 0;
    let ch12 = 0;
    let ch13 = 0;
    let ch15 = 0;
    for (const l of earnings) {
      const c = (l.code ?? '').trim().toUpperCase();
      const v = parseDa(l.amount_enc);
      if (c === 'BASE' || c === 'IEP') ch11 += v;
      else if (c === 'POSTE' || c === 'ICR') ch13 += v;
      else if (c === 'AF' || c === 'MAJ' || c === 'SU' || c === 'FAM') ch15 += v;
      else ch12 += v;
    }
    const r2 = (n: number) => Math.round(n * 100) / 100;
    return [
      { code: '11', label: i18n.language === 'fr' ? 'Traitements' : 'الرواتب', value: r2(ch11) },
      { code: '12', label: i18n.language === 'fr' ? 'Primes & ind.' : 'العلاوات', value: r2(ch12) },
      { code: '13', label: i18n.language === 'fr' ? 'Majorations (Poste)' : 'الزيادات', value: r2(ch13) },
      { code: '15', label: i18n.language === 'fr' ? 'Alloc. fam. / SU' : 'المنح العائلية / أ.و', value: r2(ch15) },
    ];
  })();
  const priNotes = legacyLines.filter((l) => isPriNoteLine(l.code));
  const priAmounts = legacyLines.filter((l) => isPriAmountLine(l.code));
  const priCompanions = legacyLines.filter(
    (l) => !isPriNoteLine(l.code) && !isPriAmountLine(l.code),
  );

  function LineTable({
    title,
    rows,
  }: {
    title: string;
    rows: typeof lines;
  }) {
    if (rows.length === 0) return null;
    return (
      <section className="mb-2 overflow-hidden rounded-sm border border-strong bg-desk-raised">
        <h3 className="border-b border-desk bg-grid-header px-2 py-1 text-[13px] font-semibold text-grid-header">
          {title}
        </h3>
        <table className="w-full border-collapse text-xs">
          <tbody>
            {rows.map((l) => (
              <tr key={l.id} className="border-b border-desk desk-row">
                <td className="w-16 px-2 py-0.5 font-mono text-ink-muted">{l.code}</td>
                <td className="px-2 py-0.5 text-ink">
                  {pickArFr(i18n.language, l.label_ar, l.label_fr)}
                </td>
                <td className="w-24 px-2 py-0.5 text-end font-mono font-semibold text-ink">
                  {l.amount_enc}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    );
  }

  const workerName = meta
    ? `${meta.last_name_ar ?? ''} ${meta.first_name_ar ?? ''}`.trim()
    : '';
  const viewYear = emptyMonth?.year ?? meta?.year ?? new Date().getFullYear();
  const viewMonth = emptyMonth?.month ?? meta?.month ?? new Date().getMonth() + 1;
  const yearChoices = Array.from(
    new Set([
      ...allRuns.map((r) => r.year),
      ...workerMonths.map((w) => w.year),
      viewYear,
      viewYear - 1,
      viewYear + 1,
    ]),
  ).sort((a, b) => b - a);

  return (
    <PageFrame
      title={t('payroll.slipTitle')}
      subtitle={
        meta
          ? `${meta.matricule ?? ''} · ${workerName} · ${viewYear}-${String(viewMonth).padStart(2, '0')} · ${payrollStatusLabel(meta.run_status ?? '', t)}${
              isContractEchelon(meta.echelon)
                ? ` · ${t('personnel.careerContractYears')}: ${contractYearsFromIep(meta.echelon_index)} (${contractPctFromIep(
                    meta.echelon_index,
                  ).toLocaleString(i18n.language, { maximumFractionDigits: 2 })}%)`
                : ''
            }${meta.net_enc ? ` · ${t('payroll.net')}: ${meta.net_enc}` : ''}`
          : undefined
      }
      command={
        <CommandBar>
          {isDetailWindow() ? (
            <Button icon={Icons.cancel}
              variant="secondary"
              onClick={() => void closeCurrentDetailWindow()}
            >
              {t('common.closeWindow')}
            </Button>
          ) : (
            <Button icon={Icons.back}
              variant="secondary"
              onClick={() =>
                go({
                  page: 'payroll',
                  runId: meta?.run_id ?? nav.runId,
                  workerId: workerId,
                })
              }
            >
              {t('payroll.back')}
            </Button>
          )}
          <CommandSep />
          <Button icon={Icons.prev}
            variant="secondary"
            className="!px-2"
            disabled={busy || !workerId}
            title={t('payroll.prevMonth')}
            onClick={() => shiftViewMonth(-1)}
          >
            
          </Button>
          <ToolbarSelect
            className="!w-20"
            value={String(viewYear)}
            disabled={busy || !workerId}
            onChange={(e) => onSlipYearChange(Number(e.target.value))}
            aria-label={t('common.year')}
          >
            {yearChoices.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </ToolbarSelect>
          <ToolbarSelect
            className="!w-28"
            value={String(viewMonth)}
            disabled={busy || !workerId}
            onChange={(e) => onSlipMonthChange(Number(e.target.value))}
            aria-label={t('common.month')}
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
              const has = workerMonths.some((w) => w.year === viewYear && w.month === m);
              return (
                <option key={m} value={m}>
                  {formatMonthOption(m, i18n.language)}
                  {has ? ' ●' : ''}
                </option>
              );
            })}
          </ToolbarSelect>
          <Button icon={Icons.next}
            variant="secondary"
            className="!px-2"
            disabled={busy || !workerId}
            title={t('payroll.nextMonth')}
            onClick={() => shiftViewMonth(1)}
          >
            
          </Button>
          {!emptyMonth && meta?.employee_id && (
            <>
              <CommandSep />
              <ToolbarSelect
                className="!w-16"
                value={printLocale}
                onChange={(e) => {
                  const loc = e.target.value as DocumentLocale;
                  setPrintLocale(loc);
                  savePrintLocale(loc);
                }}
                aria-label={t('payroll.printLocale')}
              >
                <option value="ar">ع</option>
                <option value="fr">FR</option>
              </ToolbarSelect>
              <Button icon={Icons.print} variant="secondary" disabled={busy} onClick={() => void printBulletin()}>
                {t('payroll.printBulletin')}
              </Button>
              <Button icon={Icons.print} variant="secondary" disabled={busy} onClick={() => void printDecompte()}>
                {t('payroll.printDecompte')}
              </Button>
            </>
          )}
          {canEdit && !immutable && !emptyMonth && (
            <>
              <CommandSep />
              <Button icon={Icons.calculate} variant="primary" disabled={busy} onClick={() => void saveAdjustments()}>
                {t('payroll.recalcSlip')}
              </Button>
            </>
          )}
          {canEdit && emptyMonth && emptyMonth.status !== 'imported' && emptyMonth.status !== 'closed' && (
            <>
              <CommandSep />
              <Button icon={Icons.add} variant="successOutline" disabled={busy} onClick={() => void createSlipForEmptyMonth()}>
                {t('payroll.createSlip')}
              </Button>
            </>
          )}
        </CommandBar>
      }
    >
      <div className="min-h-0 flex-1 space-y-2 overflow-auto">
        {emptyMonth ? (
          <div className="rounded-sm border border-strong bg-desk-chrome p-4 text-center text-xs">
            <p className="mb-2 font-semibold text-navy">
              {emptyMonth.year}-{String(emptyMonth.month).padStart(2, '0')} —{' '}
              {t('payroll.noSlipThisMonth')}
            </p>
            {canEdit && emptyMonth.status !== 'imported' && emptyMonth.status !== 'closed' ? (
              <Button icon={Icons.add} variant="successOutline" disabled={busy} onClick={() => void createSlipForEmptyMonth()}>
                {t('payroll.createSlip')}
              </Button>
            ) : (
              <p className="text-ink-muted">{t('payroll.adjReadOnly')}</p>
            )}
          </div>
        ) : (
          <>
            {canEdit && (
              <section className="rounded-sm border border-strong bg-desk-chrome p-2">
                <h3 className="mb-1 text-[13px] font-semibold text-navy">{t('payroll.adjTitle')}</h3>
                <p className="mb-2 text-[12px] text-ink-muted">
                  {immutable ? t('payroll.adjReadOnly') : t('payroll.adjHelp')}
                </p>
                <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
                  <TextField
                    label={t('payroll.absenceDays')}
                    type="number"
                    min={0}
                    step="0.5"
                    disabled={immutable || !canEdit}
                    value={adj.absence_days}
                    onChange={(e) => setAdj({ ...adj, absence_days: Number(e.target.value) })}
                  />
                  <TextField
                    label={t('payroll.mutuelle')}
                    type="number"
                    min={0}
                    step="0.01"
                    disabled={immutable || !canEdit}
                    value={adj.mutuelle_da}
                    onChange={(e) => setAdj({ ...adj, mutuelle_da: Number(e.target.value) })}
                  />
                  <TextField
                    label={t('payroll.oeuvreSocial')}
                    type="number"
                    min={0}
                    step="0.01"
                    disabled={immutable || !canEdit}
                    value={adj.oeuvre_social_da}
                    onChange={(e) => setAdj({ ...adj, oeuvre_social_da: Number(e.target.value) })}
                  />
                  <TextField
                    label={t('payroll.monthlyDedCurrent')}
                    type="number"
                    min={0}
                    step="0.01"
                    disabled={immutable || !canEdit}
                    value={adj.other_deduction_da}
                    onChange={(e) => setAdj({ ...adj, other_deduction_da: Number(e.target.value) })}
                  />
                  <TextField
                    label={t('payroll.monthlyDedPrior')}
                    type="number"
                    min={0}
                    step="0.01"
                    disabled={immutable || !canEdit}
                    value={adj.monthly_ded_prior_year_da}
                    onChange={(e) =>
                      setAdj({ ...adj, monthly_ded_prior_year_da: Number(e.target.value) })
                    }
                  />
                </div>
              </section>
            )}

            <div className="grid gap-2 lg:grid-cols-2">
              <div>
                <LineTable title={t('payroll.sectionEarnings')} rows={earnings} />
                <LineTable title={t('payroll.sectionInfo')} rows={infos} />
              </div>
              <div>
                <LineTable title={t('payroll.sectionDeductions')} rows={deductions} />
                <LineTable title={t('payroll.sectionNet')} rows={nets} />
              </div>
            </div>

            {earnings.length > 0 && (
              <section className="overflow-hidden rounded-sm border border-strong bg-desk-raised">
                <div className="grid grid-cols-2 divide-x divide-desk sm:grid-cols-4 rtl:divide-x-reverse">
                  {chapterSums.map((ch) => (
                    <div key={ch.code} className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs">
                      <span className="flex items-center gap-1.5">
                        <span className="rounded-sm bg-grid-header px-1.5 py-0.5 font-mono font-bold text-grid-header">
                          {ch.code}
                        </span>
                        <span className="text-ink-secondary">{ch.label}</span>
                      </span>
                      <span className="font-mono font-bold tabular-nums text-navy">
                        {ch.value.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
                {meta && (
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-desk bg-desk-chrome px-3 py-1 text-xs">
                    <span className="text-ink-secondary">
                      {i18n.language === 'fr' ? 'Enfants (total) :' : 'عدد الأبناء (الإجمالي) :'}{' '}
                      <strong className="font-mono text-navy">{meta.children_count ?? 0}</strong>
                    </span>
                    <span className="text-ink-secondary">
                      {i18n.language === 'fr' ? 'Enfants > 10 ans :' : 'الأبناء أكثر من 10 سنوات :'}{' '}
                      <strong className="font-mono text-navy">{meta.children_over_10 ?? 0}</strong>
                    </span>
                  </div>
                )}
              </section>
            )}

            {legacyLines.length > 0 && (
              <section className="space-y-2 rounded-sm border border-desk bg-desk-chrome p-2">
                <h3 className="text-[13px] font-semibold text-navy">{t('payroll.sectionLegacyPri')}</h3>
                <p className="text-[12px] text-ink-muted">{t('payroll.sectionLegacyPriHelp')}</p>
                <div className="grid gap-2 lg:grid-cols-3">
                  <LineTable title={t('payroll.sectionPriNotes')} rows={priNotes} />
                  <LineTable title={t('payroll.sectionPriAmounts')} rows={priAmounts} />
                  <LineTable title={t('payroll.sectionPriCompanions')} rows={priCompanions} />
                </div>
              </section>
            )}

            {lines.length === 0 && (
              <p className="rounded-sm border border-desk bg-desk-raised px-3 py-6 text-center text-ink-muted">
                {t('payroll.empty')}
              </p>
            )}
          </>
        )}
      </div>
    </PageFrame>
  );
}

