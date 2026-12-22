/**
 * Epic DECL — build/print/export 301 bis, G50, DAS.
 */
import {
  buildDeclaration301Document,
  buildDeclaration301Excel,
  buildDeclarationDasDocument,
  buildDeclarationDasExcel,
  buildDeclarationG50Document,
  buildDeclarationG50Excel,
} from '@paie/shared';
import { queryAll } from '../../db/client';
import type { DocumentLocale } from '../../types/printTemplate';
import { saveBankExportBinary, saveBankExportFile } from '../export/saveTextFile';
import { loadBankAsciiConfig } from '../export/loadBankAsciiConfig';
import { loadOrgHeader } from '../print/loadOrgHeader';
import { loadTresorMeta } from '../print/loadTresorMeta';
import {
  openDeclaration301Print,
  openDeclarationDasPrint,
  openDeclarationG50Print,
  savePrintLocale,
} from '../print/openDecomptePrint';
import {
  calcForWorker,
  loadRendementMensuel,
  loadWorkerForCalc,
  PAY_EMP_COLS_SQL,
  PAY_SNAP_JOIN_SQL,
  parseDa,
  slipAdjFromRow,
  type SlipAdj,
} from './payrollCalc';
import { listPayrollRuns, pickDefaultPayrollRun } from './runPayrollReport';

export { listPayrollRuns, pickDefaultPayrollRun };

export type DeclarationKind = '301bis' | 'g50' | 'das';
export type DeclarationOutput = 'print' | 'excel';

export interface DeclarationRunOptions {
  kind: DeclarationKind;
  output: DeclarationOutput;
  year: number;
  /** Required for 301bis / g50 */
  month?: number;
  locale: DocumentLocale;
  quittanceNo?: string;
  paymentMode?: string;
  workerType?: string;
}

export interface DeclarationRunResult {
  ok: boolean;
  messageKey: string;
  messageParams?: Record<string, string | number>;
  tone: 'ok' | 'error';
}

interface SlipRow {
  id: string;
  employee_id: string;
  matricule: string | null;
  last_name_ar: string | null;
  first_name_ar: string | null;
  employment_type: string | null;
  filiere_code: string | null;
}

function fail(messageKey: string, messageParams?: Record<string, string | number>): DeclarationRunResult {
  return { ok: false, messageKey, messageParams, tone: 'error' };
}

function ok(messageKey: string, messageParams?: Record<string, string | number>): DeclarationRunResult {
  return { ok: true, messageKey, messageParams, tone: 'ok' };
}

function isContractuel(slip: SlipRow): boolean {
  return (
    (slip.filiere_code ?? '').toLowerCase() === 'contractuel' ||
    (slip.employment_type ?? '').toLowerCase().includes('contract')
  );
}

async function loadAdj(payslipId: string): Promise<SlipAdj> {
  const adjRows = await queryAll<SlipAdj & Record<string, unknown>>(
    `SELECT absence_days, mutuelle_da, oeuvre_social_da, other_deduction_da, monthly_ded_prior_year_da
     FROM payslips WHERE id=? AND is_deleted=0 LIMIT 1`,
    [payslipId],
  );
  return slipAdjFromRow(adjRows[0]);
}

async function loadSlipsForMonth(year: number, month: number): Promise<SlipRow[]> {
  const runs = await queryAll<{ id: string } & Record<string, unknown>>(
    `SELECT id FROM payroll_runs
     WHERE year=? AND month=? AND is_deleted=0
     ORDER BY updated_at DESC LIMIT 1`,
    [year, month],
  );
  const runId = runs[0]?.id;
  if (!runId) return [];
  return queryAll<SlipRow & Record<string, unknown>>(
    `SELECT p.id, p.employee_id,
            e.matricule, e.last_name_ar, e.first_name_ar,
            ${PAY_EMP_COLS_SQL}
     FROM payslips p
     JOIN employees e ON e.id = p.employee_id
     ${PAY_SNAP_JOIN_SQL}
     WHERE p.run_id=? AND p.is_deleted=0
     ORDER BY e.last_name_ar`,
    [runId],
  ) as Promise<SlipRow[]>;
}

async function loadSlipsForYear(year: number): Promise<(SlipRow & { month: number })[]> {
  const runs = await queryAll<{ id: string; month: number } & Record<string, unknown>>(
    `SELECT id, month FROM payroll_runs
     WHERE year=? AND is_deleted=0
     ORDER BY month`,
    [year],
  );
  const out: (SlipRow & { month: number })[] = [];
  for (const run of runs) {
    const slips = await queryAll<SlipRow & Record<string, unknown>>(
      `SELECT p.id, p.employee_id,
              e.matricule, e.last_name_ar, e.first_name_ar,
              ${PAY_EMP_COLS_SQL}
       FROM payslips p
       JOIN employees e ON e.id = p.employee_id
       ${PAY_SNAP_JOIN_SQL}
       WHERE p.run_id=? AND p.is_deleted=0`,
      [run.id],
    );
    for (const s of slips) {
      out.push({ ...(s as SlipRow), month: run.month });
    }
  }
  return out;
}

type CalcRow = {
  matricule: string;
  fullName: string;
  baseImposable: number;
  irg: number;
  ss: number;
  isContractuel: boolean;
  employeeId: string;
  month?: number;
};

async function calcRows(
  slips: (SlipRow & { month?: number })[],
  year: number,
  monthFallback: number,
): Promise<CalcRow[]> {
  const out: CalcRow[] = [];
  for (const slip of slips) {
    const worker = await loadWorkerForCalc(slip.employee_id);
    if (!worker) continue;
    const month = slip.month ?? monthFallback;
    const adj = await loadAdj(slip.id);
    const rend = await loadRendementMensuel(slip.employee_id, year, month);
    const calc = calcForWorker(worker, adj, { rendementMensuel: rend });
    const fullName = `${slip.last_name_ar ?? ''} ${slip.first_name_ar ?? ''}`.trim();
    out.push({
      matricule: slip.matricule ?? '',
      fullName,
      baseImposable: calc.baseImposable,
      irg: calc.irg,
      ss: calc.ss,
      isContractuel: isContractuel(slip),
      employeeId: slip.employee_id,
      month,
    });
  }
  return out;
}

export async function runDeclaration(
  options: DeclarationRunOptions,
): Promise<DeclarationRunResult> {
  savePrintLocale(options.locale);
  const org = await loadOrgHeader();
  const bankCfg = await loadBankAsciiConfig();
  const tresorMeta = await loadTresorMeta();
  const ordonnateurCode = bankCfg.ordonnateurCode || '107413';

  if (options.kind === 'das') {
    const slips = await loadSlipsForYear(options.year);
    if (slips.length === 0) return fail('decl.noData');
    const rows = await calcRows(slips, options.year, 1);
    if (rows.length === 0) return fail('decl.noData');
    const doc = buildDeclarationDasDocument({
      year: options.year,
      org,
      ordonnateurCode,
      slips: rows.map((r) => ({
        employeeId: r.employeeId,
        matricule: r.matricule,
        fullName: r.fullName,
        month: r.month ?? 1,
        baseImposable: r.baseImposable,
        irg: r.irg,
        ss: r.ss,
        isContractuel: r.isContractuel,
      })),
    });
    if (!doc) return fail('decl.noData');
    if (options.output === 'excel') {
      const file = buildDeclarationDasExcel(doc);
      if (!(await saveBankExportFile(file.filename, file.text, 'excel'))) {
        return fail('decl.exportCancelled');
      }
      return ok('decl.excelOk', { count: doc.headcount });
    }
    if (!(await openDeclarationDasPrint(doc, options.locale))) {
      return fail('decl.printBlocked');
    }
    return ok('decl.printOk', { count: doc.headcount });
  }

  const month = options.month;
  if (month == null || month < 1 || month > 12) return fail('decl.needMonth');
  const slips = await loadSlipsForMonth(options.year, month);
  if (slips.length === 0) return fail('decl.noData');
  const rows = await calcRows(slips, options.year, month);
  if (rows.length === 0) return fail('decl.noData');

  const totalBase = rows.reduce((s, r) => s + r.baseImposable, 0);
  const totalIrg = rows.reduce((s, r) => s + r.irg, 0);
  const totalSs = rows.reduce((s, r) => s + r.ss, 0);

  if (options.kind === '301bis') {
    const doc = buildDeclaration301Document({
      year: options.year,
      month,
      org,
      ordonnateurCode,
      slips: rows.map((r) => ({
        matricule: r.matricule,
        fullName: r.fullName,
        baseImposable: r.baseImposable,
        irg: r.irg,
        isContractuel: r.isContractuel,
      })),
    });
    if (!doc) return fail('decl.noData');
    if (options.output === 'excel') {
      const file = buildDeclaration301Excel(doc);
      if (!(await saveBankExportFile(file.filename, file.text, 'excel'))) {
        return fail('decl.exportCancelled');
      }
      return ok('decl.excelOk', { count: doc.headcount });
    }
    if (!(await openDeclaration301Print(doc, options.locale))) {
      return fail('decl.printBlocked');
    }
    return ok('decl.printOk', { count: doc.headcount });
  }

  // g50
  const doc = buildDeclarationG50Document({
    year: options.year,
    month,
    org,
    ordonnateurCode,
    headcount: rows.length,
    totalBase,
    totalIrg,
    totalSs,
    nif: tresorMeta.nif,
    quittanceNo: options.quittanceNo,
    paymentMode: options.paymentMode,
    workerType: options.workerType,
  });
  if (!doc) return fail('decl.noData');
  if (options.output === 'excel') {
    const file = await buildDeclarationG50Excel(doc);
    if (!(await saveBankExportBinary(file.filename, file.buffer))) {
      return fail('decl.exportCancelled');
    }
    return ok('decl.excelOk', { count: doc.headcount });
  }
  if (!(await openDeclarationG50Print(doc, options.locale))) {
    return fail('decl.printBlocked');
  }
  return ok('decl.printOk', { count: doc.headcount });
}
