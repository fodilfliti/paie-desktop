import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  CommandBar,
  CommandSep,
  ConfirmDialog,
  DataGrid,
  PageFrame,
  StatusMsg,
  TextField,
  ToolbarField,
  ToolbarSelect,
} from '../../components/ui';
import { queryAll, runSql } from '../../db/client';
import { pickArFr } from '../../lib/labels';
import { useAuth } from '../auth/types';
import {
  loadPrintLocale,
  openBulletinPrint,
  openCnasPrint,
  openCosPrint,
  openDecomptePrint,
  openMandatPrint,
  savePrintLocale,
} from '../print/openDecomptePrint';
import { loadOrgHeader } from '../print/loadOrgHeader';
import { loadBankAsciiConfig } from '../export/loadBankAsciiConfig';
import { saveTextFile } from '../export/saveTextFile';
import type { DocumentLocale } from '../../types/printTemplate';
import {
  buildBankAsciiFile,
  buildBulletinDocument,
  buildCnasDocuments,
  buildCosDocuments,
  buildDecompteDocument,
  buildMandatDocuments,
  decompteVariantForFiliere,
  DEFAULT_PAYROLL_SCOPE,
  filterByPayrollScope,
  matchesBankAsciiChannel,
  matchesWorkerScope,
  PAYMENT_CHANNEL_FILTERS,
  type BankAsciiChannel,
  type PaymentChannelFilter,
  type PayrollListScope,
  type WorkerScope,
} from '@paie/shared';
import {
  calcForWorker,
  decodeDev,
  loadRendementMensuel,
  loadWorkerForCalc,
  parseDa,
  persistPayslipCalc,
  type SlipAdj,
} from './payrollCalc';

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
  employment_type: string | null;
  filiere_code: string | null;
  payment_method_code: string | null;
  payment_name_ar: string | null;
  payment_name_fr: string | null;
}

export function PayrollPage() {
  const { t } = useTranslation();
  const { go, hasRole, nav } = useAuth();
  const canCalc = hasRole('accountant', 'admin');
  const [runs, setRuns] = useState<RunRow[]>([]);
  const [slips, setSlips] = useState<SlipRow[]>([]);
  const [newYear, setNewYear] = useState(new Date().getFullYear());
  const [newMonth, setNewMonth] = useState(new Date().getMonth() + 1);
  const [msg, setMsg] = useState('');
  const [msgTone, setMsgTone] = useState<'ok' | 'error'>('ok');
  const [confirmClose, setConfirmClose] = useState(false);
  const [focusName, setFocusName] = useState<string | null>(null);
  /** Local jours edits before batch recalc */
  const [joursDraft, setJoursDraft] = useState<Record<string, number>>({});
  const [joursDirty, setJoursDirty] = useState(false);
  const [listScope, setListScope] = useState<PayrollListScope>(DEFAULT_PAYROLL_SCOPE);
  const [printLocale, setPrintLocale] = useState<DocumentLocale>(() => loadPrintLocale('ar'));
  const [batchBusy, setBatchBusy] = useState(false);
  const [bordereau, setBordereau] = useState('000010');

  const runId = nav.runId ?? '';
  const focusWorkerId = nav.workerId ?? null;

  function flash(text: string, tone: 'ok' | 'error' = 'ok') {
    setMsg(text);
    setMsgTone(tone);
  }

  function selectRun(id: string) {
    go({ page: 'payroll', runId: id, workerId: focusWorkerId });
  }

  async function reloadRuns() {
    const r = await queryAll<RunRow>(
      `SELECT id, year, month, status FROM payroll_runs WHERE is_deleted=0
       ORDER BY year DESC, month DESC`,
    );
    setRuns(r);
    if (!runId && r[0]) {
      go({ page: 'payroll', runId: r[0].id, workerId: focusWorkerId });
    } else if (runId && !r.some((x) => x.id === runId) && r[0]) {
      go({ page: 'payroll', runId: r[0].id, workerId: focusWorkerId });
    }
    return r;
  }

  async function reloadSlips(id: string) {
    setSlips(
      await queryAll<SlipRow>(
        `SELECT p.id, p.employee_id, p.net_enc, p.gross_enc, p.absence_days,
                e.matricule, e.last_name_ar, e.first_name_ar,
                e.last_name_fr, e.first_name_fr,
                e.employment_type, e.filiere_code,
                pm.code AS payment_method_code,
                pm.name_ar AS payment_name_ar,
                pm.name_fr AS payment_name_fr
         FROM payslips p
         JOIN employees e ON e.id = p.employee_id
         LEFT JOIN ref_payment_method pm ON pm.id = e.payment_method_id AND pm.is_deleted=0
         WHERE p.run_id=? AND p.is_deleted=0
         ORDER BY e.last_name_ar`,
        [id],
      ),
    );
    setJoursDraft({});
    setJoursDirty(false);
  }

  useEffect(() => {
    void reloadRuns();
  }, []);

  useEffect(() => {
    if (!runId) {
      setSlips([]);
      setJoursDraft({});
      setJoursDirty(false);
      return;
    }
    void reloadSlips(runId);
  }, [runId]);

  useEffect(() => {
    if (!focusWorkerId) {
      setFocusName(null);
      return;
    }
    void (async () => {
      const rows = await queryAll<{ last_name_ar: string | null; first_name_ar: string | null; matricule: string | null }>(
        `SELECT last_name_ar, first_name_ar, matricule FROM employees WHERE id=? AND is_deleted=0`,
        [focusWorkerId],
      );
      const w = rows[0];
      if (w) {
        setFocusName(
          `${w.last_name_ar ?? ''} ${w.first_name_ar ?? ''}`.trim() || w.matricule || focusWorkerId,
        );
      } else setFocusName(null);
    })();
  }, [focusWorkerId]);

  const current = runs.find((r) => r.id === runId);
  const immutable = current?.status === 'imported' || current?.status === 'closed';
  const chrono = [...runs].sort((a, b) => a.year * 12 + a.month - (b.year * 12 + b.month));
  const chronoIdx = chrono.findIndex((r) => r.id === runId);
  const prevRun = chronoIdx > 0 ? chrono[chronoIdx - 1] : null;
  const nextRun = chronoIdx >= 0 && chronoIdx < chrono.length - 1 ? chrono[chronoIdx + 1] : null;

  const scopedSlips = filterByPayrollScope(slips, listScope);
  const displaySlips = focusWorkerId
    ? scopedSlips.filter((s) => s.employee_id === focusWorkerId)
    : scopedSlips;

  const viewYear = current?.year ?? newYear;
  const viewMonth = current?.month ?? newMonth;
  const yearChoices = Array.from(
    new Set([...runs.map((r) => r.year), viewYear, viewYear - 1, viewYear + 1]),
  ).sort((a, b) => b - a);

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
    setNewYear(y);
    setNewMonth(m);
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
  const selectedSlipId = focusedSlip?.id ?? null;

  function openSlip(s: SlipRow) {
    go({
      page: 'payroll-slip',
      runId,
      payslipId: s.id,
      workerId: s.employee_id,
    });
  }

  function joursValue(s: SlipRow): number {
    if (Object.prototype.hasOwnProperty.call(joursDraft, s.id)) {
      return joursDraft[s.id]!;
    }
    return parseDa(s.absence_days);
  }

  function setJoursForSlip(slipId: string, days: number) {
    setJoursDraft((prev) => ({ ...prev, [slipId]: Math.max(0, days) }));
    setJoursDirty(true);
  }

  /** Persist pending jours edits to payslips before calc. */
  async function flushJoursDrafts() {
    const entries = Object.entries(joursDraft);
    if (entries.length === 0) return;
    const now = new Date().toISOString();
    for (const [slipId, days] of entries) {
      await runSql(`UPDATE payslips SET absence_days=?, updated_at=? WHERE id=? AND is_deleted=0`, [
        Math.max(0, days),
        now,
        slipId,
      ]);
    }
  }

  async function calculateDraft() {
    if (!canCalc || !runId || !current || immutable) return;
    if (current.status !== 'draft' && current.status !== 'calculated') {
      flash(t('payroll.calcDraftOnly'), 'error');
      return;
    }
    await flushJoursDrafts();
    const workersRaw = await queryAll<{
      id: string;
      children_count: number | null;
      children_over_10: number | null;
      spouse_unemployed: number | null;
      filiere_code: string | null;
      employment_type: string | null;
      payment_method_code: string | null;
      marital_status: string | null;
      is_handicapped: number | null;
      category_no: number | null;
      echelon_index: number | null;
      base_index: number | null;
      poste_superieur_index: number | null;
      grade_name_ar: string | null;
    }>(
      `SELECT e.id, e.children_count, e.children_over_10, e.spouse_unemployed, e.filiere_code,
              e.employment_type, e.marital_status, e.is_handicapped,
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
       WHERE e.is_deleted=0`,
    );
    const workers = filterByPayrollScope(workersRaw, listScope);
    const now = new Date().toISOString();
    for (const w of workers) {
      const existingAdj = await queryAll<SlipAdj>(
        `SELECT absence_days, mutuelle_da, oeuvre_social_da, other_deduction_da
         FROM payslips WHERE run_id=? AND employee_id=? AND is_deleted=0 LIMIT 1`,
        [runId, w.id],
      );
      const adj: SlipAdj = {
        absence_days: parseDa(existingAdj[0]?.absence_days),
        mutuelle_da: parseDa(existingAdj[0]?.mutuelle_da),
        oeuvre_social_da: parseDa(existingAdj[0]?.oeuvre_social_da),
        other_deduction_da: parseDa(existingAdj[0]?.other_deduction_da),
      };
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
    flash(joursDirty ? t('payroll.recalcAfterJoursDone') : t('payroll.calculated'));
  }

  async function saveJoursOnly() {
    if (!canCalc || !runId || immutable || !joursDirty) return;
    await flushJoursDrafts();
    await reloadSlips(runId);
    flash(t('payroll.joursSaved'));
  }

  async function createFocusedSlip() {
    if (!canCalc || !runId || !focusWorkerId || !current || immutable) return;
    try {
      const worker = await loadWorkerForCalc(focusWorkerId);
      if (!worker) {
        flash(t('payroll.workerMissing'), 'error');
        return;
      }
      const adj0: SlipAdj = {
        absence_days: 0,
        mutuelle_da: 0,
        oeuvre_social_da: 0,
        other_deduction_da: 0,
      };
      const rend = await loadRendementMensuel(focusWorkerId, current.year, current.month);
      const calc = calcForWorker(worker, adj0, { rendementMensuel: rend });
      const slipId = await persistPayslipCalc(runId, focusWorkerId, calc, adj0);
      if (current.status === 'draft') {
        await runSql(`UPDATE payroll_runs SET status='calculated', updated_at=? WHERE id=?`, [
          new Date().toISOString(),
          runId,
        ]);
        await reloadRuns();
      }
      await reloadSlips(runId);
      go({
        page: 'payroll-slip',
        runId,
        payslipId: slipId,
        workerId: focusWorkerId,
      });
      flash(t('payroll.slipCreated'));
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    }
  }

  async function closeRun() {
    if (!canCalc || !runId || !current || immutable) return;
    await runSql(`UPDATE payroll_runs SET status='closed', updated_at=? WHERE id=?`, [
      new Date().toISOString(),
      runId,
    ]);
    setConfirmClose(false);
    await reloadRuns();
    flash(t('payroll.closed'));
  }

  async function batchPrintScopedDecomptes() {
    if (!runId || !current || scopedSlips.length === 0) {
      flash(t('payroll.printScopeEmpty'), 'error');
      return;
    }
    setBatchBusy(true);
    try {
      const org = await loadOrgHeader();
      const docs = [];
      for (const slip of scopedSlips) {
        const worker = await loadWorkerForCalc(slip.employee_id);
        if (!worker) continue;
        const adjRows = await queryAll<SlipAdj>(
          `SELECT absence_days, mutuelle_da, oeuvre_social_da, other_deduction_da
           FROM payslips WHERE id=? AND is_deleted=0 LIMIT 1`,
          [slip.id],
        );
        const adj: SlipAdj = {
          absence_days: parseDa(adjRows[0]?.absence_days),
          mutuelle_da: parseDa(adjRows[0]?.mutuelle_da),
          oeuvre_social_da: parseDa(adjRows[0]?.oeuvre_social_da),
          other_deduction_da: parseDa(adjRows[0]?.other_deduction_da),
        };
        const rend = await loadRendementMensuel(slip.employee_id, current.year, current.month);
        const calc = calcForWorker(worker, adj, { rendementMensuel: rend });
        docs.push(
          buildDecompteDocument({
            calc,
            year: current.year,
            month: current.month,
            org,
            employee: {
              matricule: slip.matricule ?? '',
              fullName: `${slip.last_name_ar ?? ''} ${slip.first_name_ar ?? ''}`.trim(),
              gradeLabel: worker.grade_name_ar,
              categoryNo: worker.category_no,
              filiere: decompteVariantForFiliere(worker.filiere_code),
            },
          }),
        );
      }
      if (docs.length === 0) {
        flash(t('payroll.printScopeEmpty'), 'error');
        return;
      }
      const ok = await openDecomptePrint(docs, printLocale);
      if (!ok) {
        flash(t('payroll.printBlocked'), 'error');
        return;
      }
      flash(t('payroll.printBatchOpened', { count: docs.length }));
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBatchBusy(false);
    }
  }

  async function batchPrintScopedMandat() {
    if (!runId || !current || scopedSlips.length === 0) {
      flash(t('payroll.printScopeEmpty'), 'error');
      return;
    }
    setBatchBusy(true);
    try {
      const org = await loadOrgHeader();
      const slipInputs = [];
      for (const slip of scopedSlips) {
        const worker = await loadWorkerForCalc(slip.employee_id);
        if (!worker) continue;
        const adjRows = await queryAll<SlipAdj>(
          `SELECT absence_days, mutuelle_da, oeuvre_social_da, other_deduction_da
           FROM payslips WHERE id=? AND is_deleted=0 LIMIT 1`,
          [slip.id],
        );
        const adj: SlipAdj = {
          absence_days: parseDa(adjRows[0]?.absence_days),
          mutuelle_da: parseDa(adjRows[0]?.mutuelle_da),
          oeuvre_social_da: parseDa(adjRows[0]?.oeuvre_social_da),
          other_deduction_da: parseDa(adjRows[0]?.other_deduction_da),
        };
        const rend = await loadRendementMensuel(slip.employee_id, current.year, current.month);
        const calc = calcForWorker(worker, adj, { rendementMensuel: rend });
        const isContractuel =
          (slip.filiere_code ?? '').toLowerCase() === 'contractuel' ||
          (slip.employment_type ?? '').toLowerCase().includes('contract');
        slipInputs.push({
          calc,
          paymentMethodCode: slip.payment_method_code,
          bankLabel_ar: slip.payment_name_ar ?? slip.payment_method_code,
          bankLabel_fr: slip.payment_name_fr ?? slip.payment_method_code,
          isContractuel,
        });
      }
      const docs = buildMandatDocuments({
        slips: slipInputs,
        year: current.year,
        month: current.month,
        org,
      });
      if (docs.length === 0) {
        flash(t('payroll.printScopeEmpty'), 'error');
        return;
      }
      const ok = await openMandatPrint(docs, printLocale);
      if (!ok) {
        flash(t('payroll.printBlocked'), 'error');
        return;
      }
      flash(t('payroll.printMandatOpened', { count: docs.length }));
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBatchBusy(false);
    }
  }

  async function batchPrintScopedCnas() {
    if (!runId || !current || scopedSlips.length === 0) {
      flash(t('payroll.printScopeEmpty'), 'error');
      return;
    }
    setBatchBusy(true);
    try {
      const org = await loadOrgHeader();
      const slipInputs = [];
      for (const slip of scopedSlips) {
        const worker = await loadWorkerForCalc(slip.employee_id);
        if (!worker) continue;
        const adjRows = await queryAll<SlipAdj>(
          `SELECT absence_days, mutuelle_da, oeuvre_social_da, other_deduction_da
           FROM payslips WHERE id=? AND is_deleted=0 LIMIT 1`,
          [slip.id],
        );
        const adj: SlipAdj = {
          absence_days: parseDa(adjRows[0]?.absence_days),
          mutuelle_da: parseDa(adjRows[0]?.mutuelle_da),
          oeuvre_social_da: parseDa(adjRows[0]?.oeuvre_social_da),
          other_deduction_da: parseDa(adjRows[0]?.other_deduction_da),
        };
        const rend = await loadRendementMensuel(slip.employee_id, current.year, current.month);
        const calc = calcForWorker(worker, adj, { rendementMensuel: rend });
        const isContractuel =
          (slip.filiere_code ?? '').toLowerCase() === 'contractuel' ||
          (slip.employment_type ?? '').toLowerCase().includes('contract');
        slipInputs.push({
          calc,
          paymentMethodCode: slip.payment_method_code,
          isContractuel,
        });
      }
      const docs = buildCnasDocuments({
        slips: slipInputs,
        year: current.year,
        month: current.month,
        org,
      });
      if (docs.length === 0) {
        flash(t('payroll.printScopeEmpty'), 'error');
        return;
      }
      const ok = await openCnasPrint(docs, printLocale);
      if (!ok) {
        flash(t('payroll.printBlocked'), 'error');
        return;
      }
      flash(t('payroll.printCnasOpened', { count: docs.length }));
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBatchBusy(false);
    }
  }

  async function batchPrintScopedCos() {
    if (!runId || !current || scopedSlips.length === 0) {
      flash(t('payroll.printScopeEmpty'), 'error');
      return;
    }
    setBatchBusy(true);
    try {
      const org = await loadOrgHeader();
      const slipInputs = [];
      for (const slip of scopedSlips) {
        const adjRows = await queryAll<{ oeuvre_social_da: number | string | null }>(
          `SELECT oeuvre_social_da FROM payslips WHERE id=? AND is_deleted=0 LIMIT 1`,
          [slip.id],
        );
        const oeuvreSocial = parseDa(adjRows[0]?.oeuvre_social_da);
        const isContractuel =
          (slip.filiere_code ?? '').toLowerCase() === 'contractuel' ||
          (slip.employment_type ?? '').toLowerCase().includes('contract');
        slipInputs.push({
          matricule: slip.matricule ?? '',
          fullName: `${slip.last_name_ar ?? ''} ${slip.first_name_ar ?? ''}`.trim(),
          oeuvreSocial,
          paymentMethodCode: slip.payment_method_code,
          isContractuel,
        });
      }
      const docs = buildCosDocuments({
        slips: slipInputs,
        year: current.year,
        month: current.month,
        org,
      });
      if (docs.length === 0) {
        flash(t('payroll.printCosEmpty'), 'error');
        return;
      }
      const ok = await openCosPrint(docs, printLocale);
      if (!ok) {
        flash(t('payroll.printBlocked'), 'error');
        return;
      }
      flash(t('payroll.printCosOpened', { count: docs.length }));
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBatchBusy(false);
    }
  }

  async function exportBankAscii(channel: BankAsciiChannel) {
    if (!canCalc || !runId || !current) {
      flash(t('payroll.printScopeEmpty'), 'error');
      return;
    }
    const channelSlips = slips.filter(
      (s) =>
        matchesWorkerScope(s, listScope.workerScope) &&
        matchesBankAsciiChannel(s.payment_method_code, channel),
    );
    if (channelSlips.length === 0) {
      flash(t('payroll.exportChannelEmpty'), 'error');
      return;
    }
    setBatchBusy(true);
    try {
      const config = await loadBankAsciiConfig();
      const rows = [];
      for (const slip of channelSlips) {
        const worker = await loadWorkerForCalc(slip.employee_id);
        const netRaw = decodeDev(slip.net_enc);
        const net = parseDa(netRaw === '—' ? 0 : netRaw);
        const lnFr = (slip.last_name_fr ?? '').trim();
        const fnFr = (slip.first_name_fr ?? '').trim();
        const lnAr = (slip.last_name_ar ?? '').trim();
        const fnAr = (slip.first_name_ar ?? '').trim();
        const fullName =
          lnFr || fnFr
            ? `${lnFr} ${fnFr}`.trim()
            : `${lnAr} ${fnAr}`.trim();
        const accountRaw = decodeDev(worker?.bank_account_enc ?? null);
        const account = accountRaw === '—' ? '' : accountRaw;
        rows.push({ account, net, fullName });
      }
      const result = buildBankAsciiFile({
        channel,
        rows,
        year: current.year,
        month: current.month,
        bordereau,
        config,
      });
      if (result.included === 0) {
        flash(t('payroll.exportNoValidRows'), 'error');
        return;
      }
      const ok = await saveTextFile(result.filename, result.text);
      if (!ok) {
        flash(t('payroll.exportCancelled'), 'error');
        return;
      }
      flash(
        t('payroll.exportDone', {
          count: result.included,
          skipped: result.skipped,
          file: result.filename,
        }),
      );
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBatchBusy(false);
    }
  }

  return (
    <PageFrame
      title={t('payroll.title')}
      subtitle={t('payroll.subtitle')}
      command={
        <CommandBar>
          <Button
            variant="secondary"
            className="!px-2"
            disabled={!prevRun && !current && !viewYear}
            title={t('payroll.prevMonth')}
            onClick={() => {
              if (prevRun) selectRun(prevRun.id);
              else shiftMonth(-1);
            }}
          >
            ‹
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
            className="!w-28"
            value={String(viewMonth)}
            onChange={(e) => onMonthChange(Number(e.target.value))}
            aria-label={t('common.month')}
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
              const r = runs.find((x) => x.year === viewYear && x.month === m);
              return (
                <option key={m} value={m}>
                  {String(m).padStart(2, '0')}
                  {r ? ` · ${payrollStatusLabel(r.status, t)}` : ''}
                </option>
              );
            })}
          </ToolbarSelect>
          <Button
            variant="secondary"
            className="!px-2"
            disabled={!nextRun && !current && !viewYear}
            title={t('payroll.nextMonth')}
            onClick={() => {
              if (nextRun) selectRun(nextRun.id);
              else if (canCalc) {
                const ny = viewMonth === 12 ? viewYear + 1 : viewYear;
                const nm = viewMonth === 12 ? 1 : viewMonth + 1;
                void openOrCreateMonth(ny, nm);
              } else shiftMonth(1);
            }}
          >
            ›
          </Button>
          <CommandSep />
          <ToolbarSelect
            className="!w-28"
            value={listScope.workerScope}
            onChange={(e) =>
              setListScope({ ...listScope, workerScope: e.target.value as WorkerScope })
            }
            aria-label={t('payroll.scopeWorker')}
            title={t('payroll.scopeWorker')}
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
            title={t('payroll.scopePayment')}
          >
            <option value="all">{t('payroll.scopePayAll')}</option>
            {PAYMENT_CHANNEL_FILTERS.map((c) => (
              <option key={c} value={c}>
                {t(`payroll.channel${c === 'BANKS' ? 'Banks' : c === 'TRESOR' ? 'Tresor' : 'Ccp'}`)}
              </option>
            ))}
          </ToolbarSelect>
          <ToolbarSelect
            className="!w-16"
            value={printLocale}
            onChange={(e) => {
              const loc = e.target.value as DocumentLocale;
              setPrintLocale(loc);
              savePrintLocale(loc);
            }}
            aria-label={t('payroll.printLocale')}
            title={t('payroll.printLocale')}
          >
            <option value="ar">ع</option>
            <option value="fr">FR</option>
          </ToolbarSelect>
          <Button
            variant="secondary"
            disabled={batchBusy || !runId || scopedSlips.length === 0}
            onClick={() => void batchPrintScopedDecomptes()}
          >
            {t('payroll.printBatchDecompte')}
          </Button>
          <Button
            variant="secondary"
            disabled={batchBusy || !runId || scopedSlips.length === 0}
            onClick={() => void batchPrintScopedMandat()}
          >
            {t('payroll.printBatchMandat')}
          </Button>
          <Button
            variant="secondary"
            disabled={batchBusy || !runId || scopedSlips.length === 0}
            onClick={() => void batchPrintScopedCnas()}
          >
            {t('payroll.printBatchCnas')}
          </Button>
          <Button
            variant="secondary"
            disabled={batchBusy || !runId || scopedSlips.length === 0}
            onClick={() => void batchPrintScopedCos()}
          >
            {t('payroll.printBatchCos')}
          </Button>
          {canCalc && (
            <>
              <CommandSep />
              <ToolbarField
                className="!w-20"
                value={bordereau}
                maxLength={6}
                inputMode="numeric"
                placeholder="000010"
                aria-label={t('payroll.bordereau')}
                title={t('payroll.bordereau')}
                onChange={(e) =>
                  setBordereau(e.target.value.replace(/\D/g, '').slice(0, 6))
                }
              />
              <Button
                variant="secondary"
                disabled={batchBusy || !runId || !current}
                onClick={() => void exportBankAscii('CCP')}
              >
                {t('payroll.exportCcp')}
              </Button>
              <Button
                variant="secondary"
                disabled={batchBusy || !runId || !current}
                onClick={() => void exportBankAscii('TRESOR')}
              >
                {t('payroll.exportTresor')}
              </Button>
              <Button
                variant="secondary"
                disabled={batchBusy || !runId || !current}
                onClick={() => void exportBankAscii('BANKS')}
              >
                {t('payroll.exportBanks')}
              </Button>
            </>
          )}
          {current && (
            <span className="inline-flex h-7 items-center text-[11px] text-ink-secondary">
              {t('payroll.status')}: <strong className="ms-1">{payrollStatusLabel(current.status, t)}</strong>
              {immutable ? ` · ${t('payroll.viewOnly')}` : ''}
              {` · ${scopedSlips.length}/${slips.length}`}
            </span>
          )}
          {!current && canCalc && (
            <span className="inline-flex h-7 items-center text-[11px] text-ink-muted">
              {viewYear}-{String(viewMonth).padStart(2, '0')} — {t('payroll.needCreateMonth')}
            </span>
          )}
          {focusWorkerId && focusName && (
            <>
              <CommandSep />
              <span className="inline-flex h-7 max-w-[200px] items-center truncate rounded-sm border border-strong bg-navy-softBg px-2 text-[11px] font-semibold text-navy">
                {t('payroll.focusWorker', { name: focusName })}
              </span>
              {focusedSlip && (
                <Button
                  variant="link"
                  onClick={() =>
                    go({
                      page: 'payroll-slip',
                      runId,
                      payslipId: focusedSlip.id,
                      workerId: focusWorkerId,
                    })
                  }
                >
                  {t('payroll.goWorkerPayroll')}
                </Button>
              )}
              {!focusedSlip && canCalc && !immutable && runId && (
                <Button variant="primary" onClick={() => void createFocusedSlip()}>
                  {t('payroll.createSlip')}
                </Button>
              )}
              <Button
                variant="secondary"
                className="!h-6"
                onClick={() => go({ page: 'payroll', runId, workerId: null })}
              >
                {t('payroll.clearFocus')}
              </Button>
            </>
          )}
          {canCalc && (
            <>
              <CommandSep />
              <Button variant="link" onClick={() => go({ page: 'payroll-rendement' })}>
                {t('menu.openRendement')}
              </Button>
              {!runs.some((r) => r.year === viewYear && r.month === viewMonth) && (
                <Button
                  variant="secondary"
                  onClick={() => void openOrCreateMonth(viewYear, viewMonth)}
                >
                  {t('payroll.createMonth')}
                </Button>
              )}
              <Button
                variant="primary"
                disabled={immutable || !runId || !current}
                onClick={() => void calculateDraft()}
              >
                {joursDirty ? t('payroll.recalcAfterJours') : t('payroll.calculate')}
              </Button>
              {joursDirty && (
                <Button
                  variant="secondary"
                  disabled={immutable || !runId}
                  onClick={() => void saveJoursOnly()}
                >
                  {t('payroll.saveJours')}
                </Button>
              )}
              <Button
                variant="secondary"
                disabled={immutable || !runId || !current}
                onClick={() => setConfirmClose(true)}
              >
                {t('payroll.close')}
              </Button>
            </>
          )}
          <StatusMsg tone={msgTone}>{msg}</StatusMsg>
        </CommandBar>
      }
    >
      {focusWorkerId && runId && !focusedSlip && slips.length > 0 && (
        <p className="mb-2 rounded-sm border border-strong bg-[var(--warning-soft)] px-2 py-1 text-[11px] font-medium text-[var(--warning)]">
          {t('payroll.noSlipForWorker')}
        </p>
      )}
      <DataGrid
        rows={displaySlips}
        selectedId={selectedSlipId}
        empty={
          focusWorkerId && !focusedSlip ? t('payroll.noSlipForWorker') : t('payroll.empty')
        }
        onSelect={openSlip}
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
            cell: (s) => `${s.last_name_ar ?? ''} ${s.first_name_ar ?? ''}`,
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
                  className="desk-control h-6 w-14 px-1 text-end font-mono text-[11px]"
                  value={joursValue(s)}
                  title={t('payroll.absenceDays')}
                  onChange={(e) => setJoursForSlip(s.id, Number(e.target.value))}
                />
              ) : (
                <span className="font-mono text-ink-muted">{parseDa(s.absence_days)}</span>
              ),
          },
          {
            key: 'gross',
            header: t('payroll.gross'),
            width: '100px',
            className: 'font-mono',
            cell: (s) => decodeDev(s.gross_enc),
          },
          {
            key: 'net',
            header: t('payroll.net'),
            width: '90px',
            className: 'font-mono font-semibold',
            cell: (s) => decodeDev(s.net_enc),
          },
          {
            key: 'act',
            header: t('common.actions'),
            width: '80px',
            stopRowClick: true,
            cell: (s) => (
              <Button variant="link" onClick={() => openSlip(s)}>
                {t('common.open')}
              </Button>
            ),
          },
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
    </PageFrame>
  );
}

export function PayslipDetailPage() {
  const { t, i18n } = useTranslation();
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
  } | null>(null);
  const [workerMonths, setWorkerMonths] = useState<
    { run_id: string; payslip_id: string; year: number; month: number; status: string }[]
  >([]);
  const [allRuns, setAllRuns] = useState<RunRow[]>([]);
  const [adj, setAdj] = useState<SlipAdj>({
    absence_days: 0,
    mutuelle_da: 0,
    oeuvre_social_da: 0,
    other_deduction_da: 0,
  });
  const [msg, setMsg] = useState('');
  const [msgTone, setMsgTone] = useState<'ok' | 'error'>('ok');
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
    }>(
      `SELECT p.net_enc, p.gross_enc, p.employee_id, p.run_id,
              p.absence_days, p.mutuelle_da, p.oeuvre_social_da, p.other_deduction_da,
              r.status AS run_status, r.year, r.month,
              e.matricule, e.last_name_ar, e.first_name_ar
       FROM payslips p
       JOIN payroll_runs r ON r.id = p.run_id
       JOIN employees e ON e.id = p.employee_id
       WHERE p.id=?`,
      [payslipId],
    );
    const row = m[0] ?? null;
    setMeta(row);
    if (row) {
      setAdj({
        absence_days: parseDa(row.absence_days),
        mutuelle_da: parseDa(row.mutuelle_da),
        oeuvre_social_da: parseDa(row.oeuvre_social_da),
        other_deduction_da: parseDa(row.other_deduction_da),
      });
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
    setLines(raw.map((l, i) => ({ ...l, id: `${l.code}-${i}` })));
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
    setMsg('');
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
          setMsg(t('payroll.noSlipThisMonth'));
          setMsgTone('error');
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
        setMsg(t('payroll.monthOpened'));
        setMsgTone('ok');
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
            },
      );
      setLines([]);
      go({ page: 'payroll-slip', runId: run.id, payslipId: null, workerId });
      setMsg(t('payroll.noSlipThisMonth'));
      setMsgTone('error');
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
        setMsg(t('payroll.workerMissing'));
        setMsgTone('error');
        return;
      }
      const adj0: SlipAdj = {
        absence_days: 0,
        mutuelle_da: 0,
        oeuvre_social_da: 0,
        other_deduction_da: 0,
      };
      const rend = await loadRendementMensuel(workerId, emptyMonth.year, emptyMonth.month);
      const calc = calcForWorker(worker, adj0, { rendementMensuel: rend });
      const slipId = await persistPayslipCalc(emptyMonth.runId, workerId, calc, adj0);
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
      setMsg(t('payroll.slipCreated'));
      setMsgTone('ok');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
      setMsgTone('error');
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
        setMsg(t('payroll.workerMissing'));
        setMsgTone('error');
        return;
      }
      const rend = await loadRendementMensuel(meta.employee_id, meta.year, meta.month);
      const calc = calcForWorker(worker, adj, { rendementMensuel: rend });
      const org = await loadOrgHeader();
      const doc = buildDecompteDocument({
        calc,
        year: meta.year,
        month: meta.month,
        org,
        employee: {
          matricule: meta.matricule ?? '',
          fullName: `${meta.last_name_ar ?? ''} ${meta.first_name_ar ?? ''}`.trim(),
          gradeLabel: worker.grade_name_ar,
          categoryNo: worker.category_no,
          filiere: decompteVariantForFiliere(worker.filiere_code),
        },
      });
      const ok = await openDecomptePrint(doc, printLocale);
      if (!ok) {
        setMsg(t('payroll.printBlocked'));
        setMsgTone('error');
        return;
      }
      setMsg(t('payroll.printOpened'));
      setMsgTone('ok');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
      setMsgTone('error');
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
        setMsg(t('payroll.workerMissing'));
        setMsgTone('error');
        return;
      }
      const rend = await loadRendementMensuel(meta.employee_id, meta.year, meta.month);
      const calc = calcForWorker(worker, adj, { rendementMensuel: rend });
      const org = await loadOrgHeader();
      const doc = buildBulletinDocument({
        calc,
        year: meta.year,
        month: meta.month,
        org,
        employee: {
          matricule: meta.matricule ?? '',
          fullName: `${meta.last_name_ar ?? ''} ${meta.first_name_ar ?? ''}`.trim(),
          maritalStatus: worker.marital_status,
          childrenCount: worker.children_count,
          gradeLabel: worker.grade_name_ar,
          categoryNo: worker.category_no,
          baseIndex: worker.base_index,
          echelonIndex: worker.echelon_index,
          paymentMethod: worker.payment_method_code,
          bankAccount: decodeDev(worker.bank_account_enc ?? null),
        },
      });
      const ok = await openBulletinPrint(doc, printLocale);
      if (!ok) {
        setMsg(t('payroll.printBlocked'));
        setMsgTone('error');
        return;
      }
      setMsg(t('payroll.printBulletinOpened'));
      setMsgTone('ok');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
      setMsgTone('error');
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
        setMsg(t('payroll.workerMissing'));
        setMsgTone('error');
        return;
      }
      const nextAdj: SlipAdj = {
        absence_days: Math.max(0, parseDa(adj.absence_days)),
        mutuelle_da: Math.max(0, parseDa(adj.mutuelle_da)),
        oeuvre_social_da: Math.max(0, parseDa(adj.oeuvre_social_da)),
        other_deduction_da: Math.max(0, parseDa(adj.other_deduction_da)),
      };
      const rend = await loadRendementMensuel(
        meta.employee_id,
        meta.year ?? new Date().getFullYear(),
        meta.month ?? 1,
      );
      const calc = calcForWorker(worker, nextAdj, { rendementMensuel: rend });
      const slipId = await persistPayslipCalc(meta.run_id, meta.employee_id, calc, nextAdj);
      go({
        page: 'payroll-slip',
        runId: meta.run_id,
        payslipId: slipId,
        workerId: meta.employee_id,
      });
      await reloadSlip(slipId);
      setMsg(t('payroll.adjSaved'));
      setMsgTone('ok');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
      setMsgTone('error');
    } finally {
      setBusy(false);
    }
  }

  const earnings = lines.filter((l) => l.line_kind === 'earning');
  const deductions = lines.filter((l) => l.line_kind === 'deduction');
  const infos = lines.filter((l) => l.line_kind === 'info');
  const nets = lines.filter((l) => l.line_kind === 'net');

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
        <h3 className="border-b border-desk bg-grid-header px-2 py-1 text-[11px] font-semibold text-grid-header">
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
                  {decodeDev(l.amount_enc)}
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
          ? `${meta.matricule ?? ''} · ${workerName} · ${viewYear}-${String(viewMonth).padStart(2, '0')} · ${payrollStatusLabel(meta.run_status ?? '', t)}${meta.net_enc ? ` · ${t('payroll.net')}: ${decodeDev(meta.net_enc)}` : ''}`
          : undefined
      }
      command={
        <CommandBar>
          <Button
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
          <CommandSep />
          <Button
            variant="secondary"
            className="!px-2"
            disabled={busy || !workerId}
            title={t('payroll.prevMonth')}
            onClick={() => shiftViewMonth(-1)}
          >
            ‹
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
                  {String(m).padStart(2, '0')}
                  {has ? ' ●' : ''}
                </option>
              );
            })}
          </ToolbarSelect>
          <Button
            variant="secondary"
            className="!px-2"
            disabled={busy || !workerId}
            title={t('payroll.nextMonth')}
            onClick={() => shiftViewMonth(1)}
          >
            ›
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
              <Button variant="secondary" disabled={busy} onClick={() => void printBulletin()}>
                {t('payroll.printBulletin')}
              </Button>
              <Button variant="secondary" disabled={busy} onClick={() => void printDecompte()}>
                {t('payroll.printDecompte')}
              </Button>
            </>
          )}
          {canEdit && !immutable && !emptyMonth && (
            <>
              <CommandSep />
              <Button variant="primary" disabled={busy} onClick={() => void saveAdjustments()}>
                {t('payroll.recalcSlip')}
              </Button>
            </>
          )}
          {canEdit && emptyMonth && emptyMonth.status !== 'imported' && emptyMonth.status !== 'closed' && (
            <>
              <CommandSep />
              <Button variant="primary" disabled={busy} onClick={() => void createSlipForEmptyMonth()}>
                {t('payroll.createSlip')}
              </Button>
            </>
          )}
          <StatusMsg tone={msgTone}>{msg}</StatusMsg>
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
              <Button variant="primary" disabled={busy} onClick={() => void createSlipForEmptyMonth()}>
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
                <h3 className="mb-1 text-[11px] font-semibold text-navy">{t('payroll.adjTitle')}</h3>
                <p className="mb-2 text-[10px] text-ink-muted">
                  {immutable ? t('payroll.adjReadOnly') : t('payroll.adjHelp')}
                </p>
                <div className="grid gap-2 sm:grid-cols-4">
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
                    label={t('payroll.otherDeduction')}
                    type="number"
                    min={0}
                    step="0.01"
                    disabled={immutable || !canEdit}
                    value={adj.other_deduction_da}
                    onChange={(e) => setAdj({ ...adj, other_deduction_da: Number(e.target.value) })}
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

