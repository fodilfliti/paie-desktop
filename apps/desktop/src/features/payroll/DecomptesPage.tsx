/**
 * Settlement Décomptes (Paie_old decomptes.db) — NOT تفصيل الحساب prints.
 */
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatMonthOption } from '../../lib/labels';
import {
  buildMandatDecDocuments,
  buildSettlement0711NvDocuments,
  buildSettlement0711NvvDocuments,
  buildSettlementAffSBancaireDocuments,
  buildSettlementAffSChequeDocuments,
  buildSettlementAffSDocuments,
  buildSettlementDecompteExportFile,
  buildSettlementIrgDocuments,
  buildSettlementListDocuments,
  buildSettlementSsDocuments,
  DEFAULT_PAYROLL_SCOPE,
  filterByPayrollScope,
  isActiveForPayroll,
  matchesBankAsciiChannel,
  matchesWorkerScope,
  normalizeSettlementAmounts,
  PAYMENT_CHANNEL_FILTERS,
  suggestSettlementNet,
  type BankAsciiChannel,
  type BankExportFormat,
  type PaymentChannelFilter,
  type PayrollListScope,
  type Settlement0711IfrMotif,
  type SettlementDecompteAmounts,
  type WorkerScope,
} from '@paie/shared';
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
  Icons,
} from '../../components/ui';
import { queryAll, runSql } from '../../db/client';
import { useAuth } from '../auth/types';
import { scheduleAfterMutation } from '../sync';
import { loadBankAsciiConfig } from '../export/loadBankAsciiConfig';
import { PaieWorkspaceTabs } from './PaieWorkspaceTabs';
import { matchesWorkerSearch } from '../../lib/workerSearch';
import { saveBankExportFile } from '../export/saveTextFile';
import { loadOrgHeader } from '../print/loadOrgHeader';
import {
  loadPrintLocale,
  openMandatDecPrint,
  openSettlement0711Print,
  openSettlementAffSBancairePrint,
  openSettlementAffSChequePrint,
  openSettlementAffSPrint,
  openSettlementIrgPrint,
  openSettlementListPrint,
  openSettlementSsPrint,
  savePrintLocale,
} from '../print/openDecomptePrint';
import type { DocumentLocale } from '../../types/printTemplate';
import {
  decodeFieldValue,
  loadWorkerForCalc,
  PAY_EMP_COLS_SQL,
  PAY_METHOD_JOIN_SQL,
  PAY_SNAP_JOIN_SQL,
  parseDa,
} from './payrollCalc';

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
  month: number;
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
  base: number;
  irg: number;
  montant: number;
  ifr: number;
  ss: number;
  net: number;
  employment_type: string | null;
  filiere_code: string | null;
  payment_method_code: string | null;
}

type AmountField = keyof SettlementDecompteAmounts;

export function DecomptesPage() {
  const { t, i18n } = useTranslation();
  const { flash } = useFlash();
  const { hasRole } = useAuth();
  const canEdit = hasRole('accountant', 'admin');
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [period, setPeriod] = useState<PeriodRow | null>(null);
  const [lines, setLines] = useState<LineRow[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Partial<SettlementDecompteAmounts>>>({});
  const [busy, setBusy] = useState(false);
  const [listScope, setListScope] = useState<PayrollListScope>(DEFAULT_PAYROLL_SCOPE);
  const [printLocale, setPrintLocale] = useState<DocumentLocale>(() => loadPrintLocale('ar'));
  const [bordereau, setBordereau] = useState('000010');
  const [chequeObject, setChequeObject] = useState('Aff.S');
  const [ifrMotif, setIfrMotif] = useState<Settlement0711IfrMotif>('ifr');
  const [exportFormat, setExportFormat] = useState<BankExportFormat>('txt');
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

  async function reloadPeriod(y: number, m: number) {
    const rows = await queryAll<PeriodRow>(
      `SELECT id, year, month, status FROM decompte_periods
       WHERE year=? AND month=? AND is_deleted=0 LIMIT 1`,
      [y, m],
    );
    const p = rows[0] ?? null;
    setPeriod(p);
    if (!p) {
      setLines([]);
      setDrafts({});
      return;
    }
    const list = await queryAll<LineRow>(
      `SELECT d.id, d.employee_id, d.base, d.irg, d.montant, d.ifr, d.ss, d.net,
              e.matricule, e.last_name_ar, e.first_name_ar,
              e.last_name_fr, e.first_name_fr,
              ${PAY_EMP_COLS_SQL},
              pm.code AS payment_method_code
       FROM decompte_lines d
       JOIN employees e ON e.id = d.employee_id
       ${PAY_SNAP_JOIN_SQL}
       ${PAY_METHOD_JOIN_SQL}
       WHERE d.period_id=? AND d.is_deleted=0
       ORDER BY e.last_name_ar`,
      [p.id],
    );
    setLines(list);
    setDrafts({});
  }

  useEffect(() => {
    void reloadPeriod(year, month);
  }, [year, month]);

  function amountOf(row: LineRow, field: AmountField): number {
    const d = drafts[row.id];
    if (d && Object.prototype.hasOwnProperty.call(d, field)) {
      return Number(d[field] ?? 0);
    }
    return parseDa(row[field]);
  }

  function setAmount(rowId: string, field: AmountField, value: number) {
    setDrafts((prev) => ({
      ...prev,
      [rowId]: { ...prev[rowId], [field]: value },
    }));
  }

  async function openOrCreatePeriod() {
    if (!canEdit) return;
    setBusy(true);
    try {
      const existing = await queryAll<PeriodRow>(
        `SELECT id, year, month, status FROM decompte_periods
         WHERE year=? AND month=? AND is_deleted=0 LIMIT 1`,
        [year, month],
      );
      if (existing[0]) {
        setPeriod(existing[0]);
        await reloadPeriod(year, month);
        flash(t('decomptes.periodExists'));
        return;
      }
      const id = crypto.randomUUID();
      const ts = new Date().toISOString();
      await runSql(
        `INSERT INTO decompte_periods (id, year, month, status, created_at, updated_at, is_deleted, is_synced)
         VALUES (?, ?, ?, 'draft', ?, ?, 0, 0)`,
        [id, year, month, ts, ts],
      );
      await reloadPeriod(year, month);
      flash(t('decomptes.periodOpened'));
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function fillEmployees() {
    if (!canEdit || !period || immutable) return;
    setBusy(true);
    try {
      const workersRaw = await queryAll<
        AddCandidate & { employment_type: string | null; filiere_code: string | null; payment_method_code: string | null }
      >(
        `SELECT e.id, e.matricule, e.last_name_ar, e.first_name_ar, e.last_name_fr, e.first_name_fr,
                ${PAY_EMP_COLS_SQL}, e.status_code, e.career_state,
                pm.code AS payment_method_code
         FROM employees e
         ${PAY_SNAP_JOIN_SQL}
         ${PAY_METHOD_JOIN_SQL}
         WHERE e.is_deleted=0 AND IFNULL(e.status_code,'1')='1'`,
      );
      const deduped = [...new Map(workersRaw.map((w) => [w.id, w])).values()].filter(
        isActiveForPayroll,
      );
      const workers = filterByPayrollScope(deduped, listScope);
      const existing = await queryAll<{ employee_id: string }>(
        `SELECT employee_id FROM decompte_lines WHERE period_id=? AND is_deleted=0`,
        [period.id],
      );
      const have = new Set(existing.map((r) => r.employee_id));
      const ts = new Date().toISOString();
      let added = 0;
      for (const w of workers) {
        if (have.has(w.id)) continue;
        const lineId = crypto.randomUUID();
        await runSql(
          `INSERT INTO decompte_lines (
            id, period_id, employee_id, base, irg, montant, ifr, ss, net, note,
            created_at, updated_at, is_deleted, is_synced
          ) VALUES (?, ?, ?, 0, 0, 0, 0, 0, 0, NULL, ?, ?, 0, 0)`,
          [lineId, period.id, w.id, ts, ts],
        );
        scheduleAfterMutation('decompte_lines', lineId);
        added += 1;
      }
      if (added > 0 || period.status === 'draft') {
        await runSql(`UPDATE decompte_periods SET status='calculated', updated_at=? WHERE id=?`, [
          ts,
          period.id,
        ]);
        scheduleAfterMutation('decompte_periods', period.id);
      }
      await reloadPeriod(year, month);
      flash(t('decomptes.filled', { count: added }));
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
           SELECT d.employee_id FROM decompte_lines d
           WHERE d.period_id=? AND d.is_deleted=0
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
      flash(t('decomptes.addNeedSelect'), 'error');
      return;
    }
    setAddBusy(true);
    try {
      const ts = new Date().toISOString();
      let n = 0;
      for (const employeeId of ids) {
        const lineId = crypto.randomUUID();
        await runSql(
          `INSERT INTO decompte_lines (
            id, period_id, employee_id, base, irg, montant, ifr, ss, net, note,
            created_at, updated_at, is_deleted, is_synced
          ) VALUES (?, ?, ?, 0, 0, 0, 0, 0, 0, NULL, ?, ?, 0, 0)`,
          [lineId, period.id, employeeId, ts, ts],
        );
        scheduleAfterMutation('decompte_lines', lineId);
        n += 1;
      }
      if (period.status === 'draft' && n > 0) {
        await runSql(`UPDATE decompte_periods SET status='calculated', updated_at=? WHERE id=?`, [
          ts,
          period.id,
        ]);
        scheduleAfterMutation('decompte_periods', period.id);
      }
      await reloadPeriod(year, month);
      setAddOpen(false);
      flash(t('decomptes.addDone', { count: n }));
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
      `UPDATE decompte_lines SET is_deleted=1, updated_at=?, is_synced=0 WHERE id=? AND is_deleted=0`,
      [now, lineId],
    );
    scheduleAfterMutation('decompte_lines', lineId);
    setRemoveLineId(null);
    await reloadPeriod(year, month);
    flash(t('decomptes.removeDone'));
  }

  async function saveAmounts() {
    if (!canEdit || !period || immutable) return;
    setBusy(true);
    try {
      const ts = new Date().toISOString();
      let n = 0;
      for (const row of lines) {
        const draft = drafts[row.id];
        if (!draft || Object.keys(draft).length === 0) continue;
        const amounts = normalizeSettlementAmounts({
          base: amountOf(row, 'base'),
          irg: amountOf(row, 'irg'),
          montant: amountOf(row, 'montant'),
          ifr: amountOf(row, 'ifr'),
          ss: amountOf(row, 'ss'),
          net: amountOf(row, 'net'),
        });
        await runSql(
          `UPDATE decompte_lines SET base=?, irg=?, montant=?, ifr=?, ss=?, net=?, updated_at=?
           WHERE id=?`,
          [
            amounts.base,
            amounts.irg,
            amounts.montant,
            amounts.ifr,
            amounts.ss,
            amounts.net,
            ts,
            row.id,
          ],
        );
        n += 1;
      }
      if (period.status === 'draft') {
        await runSql(`UPDATE decompte_periods SET status='calculated', updated_at=? WHERE id=?`, [
          ts,
          period.id,
        ]);
      } else {
        await runSql(`UPDATE decompte_periods SET updated_at=? WHERE id=?`, [ts, period.id]);
      }
      await reloadPeriod(year, month);
      flash(t('decomptes.saved', { count: n }));
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  function suggestNets() {
    if (!canEdit || !period || immutable) return;
    setDrafts((prev) => {
      const next = { ...prev };
      for (const row of lines) {
        const net = suggestSettlementNet({
          montant: amountOf(row, 'montant'),
          irg: amountOf(row, 'irg'),
          ss: amountOf(row, 'ss'),
          ifr: amountOf(row, 'ifr'),
        });
        next[row.id] = { ...next[row.id], net };
      }
      return next;
    });
    flash(t('decomptes.netsSuggested'));
  }

  async function closePeriod() {
    if (!canEdit || !period || immutable) return;
    if (Object.keys(drafts).length > 0) {
      flash(t('decomptes.saveBeforeClose'), 'error');
      return;
    }
    await runSql(`UPDATE decompte_periods SET status='closed', updated_at=? WHERE id=?`, [
      new Date().toISOString(),
      period.id,
    ]);
    await reloadPeriod(year, month);
    flash(t('decomptes.closed'));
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

  function isContractuel(line: LineRow): boolean {
    return (
      (line.filiere_code ?? '').toLowerCase() === 'contractuel' ||
      (line.employment_type ?? '').toLowerCase().includes('contract')
    );
  }

  function displayName(line: LineRow): string {
    const lnFr = (line.last_name_fr ?? '').trim();
    const fnFr = (line.first_name_fr ?? '').trim();
    const lnAr = (line.last_name_ar ?? '').trim();
    const fnAr = (line.first_name_ar ?? '').trim();
    return lnFr || fnFr ? `${lnFr} ${fnFr}`.trim() : `${lnAr} ${fnAr}`.trim();
  }

  async function printMandatDec() {
    if (!period || displayLines.length === 0) {
      flash(t('decomptes.printEmpty'), 'error');
      return;
    }
    if (Object.keys(drafts).length > 0) {
      flash(t('decomptes.saveBeforeExport'), 'error');
      return;
    }
    setBusy(true);
    try {
      const org = await loadOrgHeader();
      const slips = displayLines.map((line) => {
        const code = (line.payment_method_code ?? '').toUpperCase() || '—';
        return {
          net: parseDa(line.net),
          ss: parseDa(line.ss),
          brut: parseDa(line.montant),
          irg: parseDa(line.irg),
          paymentMethodCode: line.payment_method_code,
          bankLabel_ar: code,
          bankLabel_fr: code,
          isContractuel: isContractuel(line),
        };
      });
      const docs = buildMandatDecDocuments({ year, month, org, slips });
      if (docs.length === 0) {
        flash(t('decomptes.printEmpty'), 'error');
        return;
      }
      const ok = await openMandatDecPrint(docs, printLocale);
      if (!ok) {
        flash(t('decomptes.printBlocked'), 'error');
        return;
      }
      flash(t('decomptes.printMandatOpened', { count: docs.length }));
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function printSettlementList() {
    if (!period || displayLines.length === 0) {
      flash(t('decomptes.printEmpty'), 'error');
      return;
    }
    if (Object.keys(drafts).length > 0) {
      flash(t('decomptes.saveBeforeExport'), 'error');
      return;
    }
    setBusy(true);
    try {
      const org = await loadOrgHeader();
      const slips = [];
      for (const line of displayLines) {
        const worker = await loadWorkerForCalc(line.employee_id);
        const accountRaw = await decodeFieldValue(worker?.bank_account_enc ?? null);
        slips.push({
          matricule: line.matricule ?? '',
          fullName: displayName(line),
          account: accountRaw === '—' ? '' : accountRaw,
          base: parseDa(line.base),
          montant: parseDa(line.montant),
          irg: parseDa(line.irg),
          ss: parseDa(line.ss),
          ifr: parseDa(line.ifr),
          net: parseDa(line.net),
          paymentMethodCode: line.payment_method_code,
          isContractuel: isContractuel(line),
        });
      }
      const docs = buildSettlementListDocuments({ year, month, org, slips });
      if (docs.length === 0) {
        flash(t('decomptes.printEmpty'), 'error');
        return;
      }
      const ok = await openSettlementListPrint(docs, printLocale);
      if (!ok) {
        flash(t('decomptes.printBlocked'), 'error');
        return;
      }
      flash(t('decomptes.printListOpened', { count: docs.length }));
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function printSettlementSs() {
    if (!period || displayLines.length === 0) {
      flash(t('decomptes.printEmpty'), 'error');
      return;
    }
    if (Object.keys(drafts).length > 0) {
      flash(t('decomptes.saveBeforeExport'), 'error');
      return;
    }
    setBusy(true);
    try {
      const org = await loadOrgHeader();
      const slips = displayLines.map((line) => ({
        ss: parseDa(line.ss),
        montant: parseDa(line.montant),
        paymentMethodCode: line.payment_method_code,
        isContractuel: isContractuel(line),
      }));
      const docs = buildSettlementSsDocuments({ year, month, org, slips });
      if (docs.length === 0) {
        flash(t('decomptes.printEmpty'), 'error');
        return;
      }
      const ok = await openSettlementSsPrint(docs, printLocale);
      if (!ok) {
        flash(t('decomptes.printBlocked'), 'error');
        return;
      }
      flash(t('decomptes.printSsOpened', { count: docs.length }));
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function printSettlementIrg() {
    if (!period || displayLines.length === 0) {
      flash(t('decomptes.printEmpty'), 'error');
      return;
    }
    if (Object.keys(drafts).length > 0) {
      flash(t('decomptes.saveBeforeExport'), 'error');
      return;
    }
    setBusy(true);
    try {
      const org = await loadOrgHeader();
      const slips = displayLines.map((line) => ({
        irg: parseDa(line.irg),
        paymentMethodCode: line.payment_method_code,
        isContractuel: isContractuel(line),
      }));
      const docs = buildSettlementIrgDocuments({ year, month, org, slips });
      if (docs.length === 0) {
        flash(t('decomptes.printEmpty'), 'error');
        return;
      }
      const ok = await openSettlementIrgPrint(docs, printLocale);
      if (!ok) {
        flash(t('decomptes.printBlocked'), 'error');
        return;
      }
      flash(t('decomptes.printIrgOpened', { count: docs.length }));
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function printSettlementAffS() {
    if (!period || displayLines.length === 0) {
      flash(t('decomptes.printEmpty'), 'error');
      return;
    }
    if (Object.keys(drafts).length > 0) {
      flash(t('decomptes.saveBeforeExport'), 'error');
      return;
    }
    setBusy(true);
    try {
      const org = await loadOrgHeader();
      const slips = [];
      for (const line of displayLines) {
        const worker = await loadWorkerForCalc(line.employee_id);
        const accountRaw = await decodeFieldValue(worker?.bank_account_enc ?? null);
        slips.push({
          matricule: line.matricule ?? '',
          fullName: displayName(line),
          account: accountRaw === '—' ? '' : accountRaw,
          net: parseDa(line.net),
          paymentMethodCode: line.payment_method_code,
          isContractuel: isContractuel(line),
        });
      }
      const docs = buildSettlementAffSDocuments({ year, month, org, slips });
      if (docs.length === 0) {
        flash(t('decomptes.printEmpty'), 'error');
        return;
      }
      const ok = await openSettlementAffSPrint(docs, printLocale);
      if (!ok) {
        flash(t('decomptes.printBlocked'), 'error');
        return;
      }
      flash(t('decomptes.printAffSOpened', { count: docs.length }));
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function printSettlementAffSCheque() {
    if (!period || displayLines.length === 0) {
      flash(t('decomptes.printEmpty'), 'error');
      return;
    }
    if (Object.keys(drafts).length > 0) {
      flash(t('decomptes.saveBeforeExport'), 'error');
      return;
    }
    setBusy(true);
    try {
      const org = await loadOrgHeader();
      const slips = [];
      for (const line of displayLines) {
        const worker = await loadWorkerForCalc(line.employee_id);
        const accountRaw = await decodeFieldValue(worker?.bank_account_enc ?? null);
        slips.push({
          matricule: line.matricule ?? '',
          fullName: displayName(line),
          account: accountRaw === '—' ? '' : accountRaw,
          net: parseDa(line.net),
          paymentMethodCode: line.payment_method_code,
          isContractuel: isContractuel(line),
        });
      }
      const docs = buildSettlementAffSChequeDocuments({
        year,
        month,
        org,
        slips,
        bordereau,
        chequeObject,
      });
      if (docs.length === 0) {
        flash(t('decomptes.printEmpty'), 'error');
        return;
      }
      const ok = await openSettlementAffSChequePrint(docs, printLocale);
      if (!ok) {
        flash(t('decomptes.printBlocked'), 'error');
        return;
      }
      flash(t('decomptes.printAffSChequeOpened', { count: docs.length }));
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function printSettlementAffSBancaire() {
    if (!period || displayLines.length === 0) {
      flash(t('decomptes.printEmpty'), 'error');
      return;
    }
    if (Object.keys(drafts).length > 0) {
      flash(t('decomptes.saveBeforeExport'), 'error');
      return;
    }
    setBusy(true);
    try {
      const org = await loadOrgHeader();
      const slips = [];
      for (const line of displayLines) {
        const worker = await loadWorkerForCalc(line.employee_id);
        const accountRaw = await decodeFieldValue(worker?.bank_account_enc ?? null);
        const cnasRows = await queryAll<{ cnas_number: string | null }>(
          `SELECT cnas_number FROM employees WHERE id=? AND is_deleted=0 LIMIT 1`,
          [line.employee_id],
        );
        const lnAr = (line.last_name_ar ?? '').trim();
        const fnAr = (line.first_name_ar ?? '').trim();
        const lnFr = (line.last_name_fr ?? '').trim();
        const fnFr = (line.first_name_fr ?? '').trim();
        const useFr = printLocale === 'fr' && (lnFr || fnFr);
        slips.push({
          matricule: line.matricule ?? '',
          lastName: useFr ? lnFr || lnAr : lnAr || lnFr,
          firstName: useFr ? fnFr || fnAr : fnAr || fnFr,
          fullName: displayName(line),
          account: accountRaw === '—' ? '' : accountRaw,
          gradeLabel: worker?.grade_name_ar ?? '',
          cnasNumber: cnasRows[0]?.cnas_number ?? '',
          net: parseDa(line.net),
          paymentMethodCode: line.payment_method_code,
          isContractuel: isContractuel(line),
        });
      }
      const docs = buildSettlementAffSBancaireDocuments({
        year,
        month,
        org,
        slips,
        bordereau,
      });
      if (docs.length === 0) {
        flash(t('decomptes.printEmpty'), 'error');
        return;
      }
      const ok = await openSettlementAffSBancairePrint(docs, printLocale);
      if (!ok) {
        flash(t('decomptes.printBlocked'), 'error');
        return;
      }
      flash(t('decomptes.printAffSBancaireOpened', { count: docs.length }));
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function printSettlement0711(variant: '0711NV' | '0711NVV') {
    if (!period || displayLines.length === 0) {
      flash(t('decomptes.printEmpty'), 'error');
      return;
    }
    if (Object.keys(drafts).length > 0) {
      flash(t('decomptes.saveBeforeExport'), 'error');
      return;
    }
    setBusy(true);
    try {
      const org = await loadOrgHeader();
      const slips = displayLines.map((line) => ({
        base: parseDa(line.base),
        montant: parseDa(line.montant),
        irg: parseDa(line.irg),
        ss: parseDa(line.ss),
        ifr: parseDa(line.ifr),
        net: parseDa(line.net),
        paymentMethodCode: line.payment_method_code,
        isContractuel: isContractuel(line),
      }));
      const docs =
        variant === '0711NVV'
          ? buildSettlement0711NvvDocuments({
              year,
              month,
              org,
              slips,
              bordereau,
              ifrMotif,
            })
          : buildSettlement0711NvDocuments({
              year,
              month,
              org,
              slips,
              bordereau,
              ifrMotif,
            });
      if (docs.length === 0) {
        flash(t('decomptes.printEmpty'), 'error');
        return;
      }
      const ok = await openSettlement0711Print(docs, printLocale);
      if (!ok) {
        flash(t('decomptes.printBlocked'), 'error');
        return;
      }
      flash(
        t(variant === '0711NVV' ? 'decomptes.print0711NvvOpened' : 'decomptes.print0711NvOpened', {
          count: docs.length,
        }),
      );
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  function amountCell(field: AmountField, width: string, headerKey: string, emphasize = false) {
    return {
      key: field,
      header: t(headerKey),
      width,
      stopRowClick: true as const,
      className: emphasize ? 'font-mono font-semibold' : 'font-mono',
      cell: (r: LineRow) =>
        canEdit && !immutable ? (
          <input
            type="number"
            min={0}
            step={0.01}
            className="desk-control h-6 w-full min-w-[4rem] px-1 text-end font-mono text-[13px]"
            value={amountOf(r, field)}
            onChange={(e) => setAmount(r.id, field, Number(e.target.value))}
          />
        ) : (
          <span className="font-mono">{fmt(parseDa(r[field]))}</span>
        ),
    };
  }

  async function exportSettlement(channel: BankAsciiChannel) {
    if (!canEdit || !period) {
      flash(t('decomptes.printEmpty'), 'error');
      return;
    }
    if (Object.keys(drafts).length > 0) {
      flash(t('decomptes.saveBeforeExport'), 'error');
      return;
    }
    const channelLines = lines.filter(
      (line) =>
        matchesWorkerScope(line, listScope.workerScope) &&
        matchesBankAsciiChannel(line.payment_method_code, channel),
    );
    if (channelLines.length === 0) {
      flash(t('payroll.exportChannelEmpty'), 'error');
      return;
    }
    setBusy(true);
    try {
      const config = await loadBankAsciiConfig();
      const rows = [];
      for (const line of channelLines) {
        const worker = await loadWorkerForCalc(line.employee_id);
        const lnFr = (line.last_name_fr ?? '').trim();
        const fnFr = (line.first_name_fr ?? '').trim();
        const lnAr = (line.last_name_ar ?? '').trim();
        const fnAr = (line.first_name_ar ?? '').trim();
        const fullName =
          lnFr || fnFr ? `${lnFr} ${fnFr}`.trim() : `${lnAr} ${fnAr}`.trim();
        const accountRaw = await decodeFieldValue(worker?.bank_account_enc ?? null);
        const account = accountRaw === '—' ? '' : accountRaw;
        rows.push({
          account,
          net: parseDa(line.net),
          fullName,
        });
      }
      const result = buildSettlementDecompteExportFile({
        channel,
        rows,
        year,
        month,
        bordereau,
        config,
        format: exportFormat,
      });
      if (result.included === 0) {
        flash(t('payroll.exportNoValidRows'), 'error');
        return;
      }
      const ok = await saveBankExportFile(result.filename, result.text, exportFormat);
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
      setBusy(false);
    }
  }

  return (
    <PageFrame
      title={t('payroll.workspaceTitle')}
      subtitle={t('decomptes.subtitle')}
      tabs={<PaieWorkspaceTabs active="payroll-decomptes" />}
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
            value={String(month)}
            onChange={(e) => setMonth(Number(e.target.value))}
            aria-label={t('common.month')}
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={m}>
                {formatMonthOption(m, i18n.language)}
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
            <span className="inline-flex h-7 items-center text-[13px] text-ink-secondary">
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
              <Button icon={Icons.openPeriod} variant="secondary" disabled={busy} onClick={() => void openOrCreatePeriod()}>
                {t('decomptes.openPeriod')}
              </Button>
              <Button icon={Icons.fill}
                variant="secondary"
                disabled={busy || !period || immutable}
                onClick={() => void fillEmployees()}
              >
                {t('decomptes.fill')}
              </Button>
              <Button icon={Icons.add}
                variant="successOutline"
                disabled={busy || !period || immutable}
                onClick={() => void openAddWorkers()}
              >
                {t('decomptes.addWorkers')}
              </Button>
              <Button icon={Icons.suggest}
                variant="secondary"
                disabled={busy || !period || immutable || displayLines.length === 0}
                onClick={() => suggestNets()}
              >
                {t('decomptes.suggestNet')}
              </Button>
              <Button icon={Icons.save}
                variant="primary"
                disabled={busy || !period || immutable || Object.keys(drafts).length === 0}
                onClick={() => void saveAmounts()}
              >
                {t('decomptes.save')}
              </Button>
              <Button icon={Icons.lock}
                variant="secondary"
                disabled={busy || !period || immutable}
                onClick={() => void closePeriod()}
              >
                {t('decomptes.close')}
              </Button>
            </>
          )}
          <ToolbarMenu icon={Icons.print}
            label={t('payroll.printMenu')}
            disabled={busy || !period}
            header={
              <div className="flex flex-col gap-1.5">
                <label className="flex items-center gap-2 text-[13px] text-ink-secondary">
                  <span className="shrink-0 font-medium text-ink">{t('payroll.printLocale')}</span>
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
                </label>
                <label className="flex items-center gap-2 text-[13px] text-ink-secondary">
                  <span className="shrink-0 font-medium text-ink">{t('payroll.bordereau')}</span>
                  <ToolbarField
                    className="!w-20 font-mono"
                    value={bordereau}
                    maxLength={6}
                    inputMode="numeric"
                    aria-label={t('payroll.bordereau')}
                    onChange={(e) =>
                      setBordereau(e.target.value.replace(/\D/g, '').slice(0, 6))
                    }
                  />
                </label>
                <label className="flex items-center gap-2 text-[13px] text-ink-secondary">
                  <span className="shrink-0 font-medium text-ink">{t('decomptes.chequeObject')}</span>
                  <ToolbarField
                    className="!w-28"
                    value={chequeObject}
                    aria-label={t('decomptes.chequeObject')}
                    onChange={(e) => setChequeObject(e.target.value.slice(0, 40))}
                  />
                </label>
                <label className="flex items-center gap-2 text-[13px] text-ink-secondary">
                  <span className="shrink-0 font-medium text-ink">{t('decomptes.ifrMotif')}</span>
                  <ToolbarSelect
                    className="!w-28"
                    value={ifrMotif}
                    aria-label={t('decomptes.ifrMotif')}
                    onChange={(e) => setIfrMotif(e.target.value as Settlement0711IfrMotif)}
                  >
                    <option value="ifr">{t('decomptes.ifrMotifIfr')}</option>
                    <option value="su">{t('decomptes.ifrMotifSu')}</option>
                  </ToolbarSelect>
                </label>
              </div>
            }
            items={[
              {
                id: 'etat',
                label: t('decomptes.printList'),
                hint: 'NV',
                disabled: displayLines.length === 0,
                onClick: () => void printSettlementList(),
              },
              {
                id: 'mandat',
                label: t('decomptes.printMandat'),
                hint: 'T1',
                disabled: displayLines.length === 0,
                onClick: () => void printMandatDec(),
              },
              {
                id: 'ss',
                label: t('decomptes.printSs'),
                hint: 'SS',
                disabled: displayLines.length === 0,
                onClick: () => void printSettlementSs(),
              },
              {
                id: 'irg',
                label: t('decomptes.printIrg'),
                hint: 'IRG',
                disabled: displayLines.length === 0,
                onClick: () => void printSettlementIrg(),
              },
              {
                id: 'affs',
                label: t('decomptes.printAffS'),
                hint: 'Aff.S',
                disabled: displayLines.length === 0,
                onClick: () => void printSettlementAffS(),
              },
              {
                id: 'affs-cheque',
                label: t('decomptes.printAffSCheque'),
                hint: 'CHQ',
                disabled: displayLines.length === 0,
                onClick: () => void printSettlementAffSCheque(),
              },
              {
                id: 'affs-bancaire',
                label: t('decomptes.printAffSBancaire'),
                hint: 'BAN',
                disabled: displayLines.length === 0,
                onClick: () => void printSettlementAffSBancaire(),
              },
              {
                id: '0711nv',
                label: t('decomptes.print0711Nv'),
                hint: '0711',
                disabled: displayLines.length === 0,
                onClick: () => void printSettlement0711('0711NV'),
              },
              {
                id: '0711nvv',
                label: t('decomptes.print0711Nvv'),
                hint: '0711V',
                disabled: displayLines.length === 0,
                onClick: () => void printSettlement0711('0711NVV'),
              },
            ]}
          />
          {canEdit && (
            <ToolbarMenu icon={Icons.export}
              label={t('payroll.exportMenu')}
              disabled={busy || !period || lines.length === 0}
              header={
                <div className="flex flex-col gap-1.5">
                  <label className="flex items-center gap-2 text-[13px] text-ink-secondary">
                    <span className="shrink-0 font-medium text-ink">{t('payroll.bordereau')}</span>
                    <ToolbarField
                      className="!w-20 font-mono"
                      value={bordereau}
                      maxLength={6}
                      inputMode="numeric"
                      aria-label={t('payroll.bordereau')}
                      onChange={(e) =>
                        setBordereau(e.target.value.replace(/\D/g, '').slice(0, 6))
                      }
                    />
                  </label>
                  <label className="flex items-center gap-2 text-[13px] text-ink-secondary">
                    <span className="shrink-0 font-medium text-ink">{t('payroll.exportFormat')}</span>
                    <ToolbarSelect
                      className="!w-24"
                      value={exportFormat}
                      aria-label={t('payroll.exportFormat')}
                      onChange={(e) =>
                        setExportFormat(e.target.value as BankExportFormat)
                      }
                    >
                      <option value="txt">{t('payroll.exportFormatTxt')}</option>
                      <option value="excel">{t('payroll.exportFormatExcel')}</option>
                    </ToolbarSelect>
                  </label>
                </div>
              }
              items={[
                {
                  id: 'ccp',
                  label: t('decomptes.exportCcp'),
                  hint: 'CCP',
                  onClick: () => void exportSettlement('CCP'),
                },
                {
                  id: 'tresor',
                  label: t('decomptes.exportTresor'),
                  hint: 'TRE',
                  onClick: () => void exportSettlement('TRESOR'),
                },
                {
                  id: 'banks',
                  label: t('decomptes.exportBanks'),
                  hint: 'BAN',
                  onClick: () => void exportSettlement('BANKS'),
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
        empty={period ? t('decomptes.emptyHint') : t('decomptes.needPeriod')}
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
            cell: (r) => (
              <span className="font-semibold">{`${r.last_name_ar ?? ''} ${r.first_name_ar ?? ''}`}</span>
            ),
          },
          amountCell('base', '88px', 'decomptes.colBase'),
          amountCell('montant', '88px', 'decomptes.colMontant'),
          amountCell('irg', '80px', 'decomptes.colIrg'),
          amountCell('ss', '80px', 'decomptes.colSs'),
          amountCell('ifr', '80px', 'decomptes.colIfr'),
          amountCell('net', '88px', 'decomptes.colNet', true),
          ...(canEdit && !immutable
            ? [
                {
                  key: 'rm',
                  header: t('decomptes.removeFromPeriod'),
                  width: '100px',
                  stopRowClick: true as const,
                  cell: (r: LineRow) => (
                    <Button icon={Icons.delete}
                      variant="dangerOutline"
                      className="!px-2"
                      onClick={() => setRemoveLineId(r.id)}
                    >
                      {t('decomptes.removeFromPeriod')}
                    </Button>
                  ),
                },
              ]
            : []),
        ]}
      />
      <ConfirmDialog
        open={!!removeLineId}
        title={t('decomptes.removeFromPeriod')}
        message={t('decomptes.removeConfirm')}
        danger
        confirmLabel={t('decomptes.removeFromPeriod')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setRemoveLineId(null)}
        onConfirm={() => removeLineId && void removeFromPeriod(removeLineId)}
      />
      <Dialog
        open={addOpen}
        title={t('decomptes.addWorkers')}
        wide
        onClose={() => {
          if (!addBusy) setAddOpen(false);
        }}
        footer={
          <>
            <Button icon={Icons.cancel} variant="secondary" disabled={addBusy} onClick={() => setAddOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button icon={Icons.add}
              variant="successOutline"
              disabled={addBusy || addSelectedCount === 0}
              onClick={() => void confirmAddWorkers()}
            >
              {addBusy
                ? t('common.loading')
                : t('decomptes.addConfirm', { count: addSelectedCount })}
            </Button>
          </>
        }
      >
        <p className="mb-2 text-[13px] text-ink-muted">{t('decomptes.addHelp')}</p>
        <TextField
          label={t('common.searchWorker')}
          value={addSearch}
          onChange={(e) => setAddSearch(e.target.value)}
        />
        {filteredAddCandidates.length === 0 ? (
          <p className="mt-2 text-ink-muted">{t('decomptes.addEmpty')}</p>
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
