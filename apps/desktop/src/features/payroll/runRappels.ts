/**
 * Epic RAP — build & print état modificatif des rappels (point-value delta).
 */
import {
  buildRappelDocument,
  listMonthsInclusive,
  POINT_VALUE_DA,
  type RappelMonthInput,
} from '@paie/shared';
import { queryAll } from '../../db/client';
import type { DocumentLocale } from '../../types/printTemplate';
import { loadBankAsciiConfig } from '../export/loadBankAsciiConfig';
import { openRappelPrint, savePrintLocale } from '../print/openDecomptePrint';
import {
  calcForWorker,
  loadRendementMensuel,
  loadWorkerForCalc,
  parseDa,
  type SlipAdj,
} from './payrollCalc';
import { listPayrollRuns } from './runPayrollReport';

export { listPayrollRuns };

export interface RappelsOptions {
  fromYear: number;
  fromMonth: number;
  toYear: number;
  toMonth: number;
  oldPointValue: number;
  newPointValue: number;
  locale: DocumentLocale;
}

export interface RappelsResult {
  ok: boolean;
  messageKey: string;
  messageParams?: Record<string, string | number>;
  tone: 'ok' | 'error';
}

interface SlipRow {
  id: string;
  employee_id: string;
  year: number;
  month: number;
  matricule: string | null;
  last_name_ar: string | null;
  first_name_ar: string | null;
  absence_days: number | null;
  mutuelle_da: number | null;
  oeuvre_social_da: number | null;
  other_deduction_da: number | null;
}

function fail(messageKey: string, messageParams?: Record<string, string | number>): RappelsResult {
  return { ok: false, messageKey, messageParams, tone: 'error' };
}

function ok(messageKey: string, messageParams?: Record<string, string | number>): RappelsResult {
  return { ok: true, messageKey, messageParams, tone: 'ok' };
}

function adjOf(r: SlipRow): SlipAdj {
  return {
    absence_days: parseDa(r.absence_days),
    mutuelle_da: parseDa(r.mutuelle_da),
    oeuvre_social_da: parseDa(r.oeuvre_social_da),
    other_deduction_da: parseDa(r.other_deduction_da),
  };
}

export async function runRappels(options: RappelsOptions): Promise<RappelsResult> {
  savePrintLocale(options.locale);
  const bankCfg = await loadBankAsciiConfig();
  const ordonnateurCode = bankCfg.ordonnateurCode || '107413';

  const oldPt = Number(options.oldPointValue);
  const newPt = Number(options.newPointValue);
  if (!(oldPt > 0) || !(newPt > 0)) return fail('rap.badPoints');
  if (Math.abs(oldPt - newPt) < 1e-9) return fail('rap.samePoints');

  const months = listMonthsInclusive(
    options.fromYear,
    options.fromMonth,
    options.toYear,
    options.toMonth,
  );
  if (months.length === 0) return fail('rap.badRange');

  const monthInputs: RappelMonthInput[] = [];
  for (const { year, month } of months) {
    const slips = await queryAll<SlipRow>(
      `SELECT p.id, p.employee_id, r.year, r.month,
              e.matricule, e.last_name_ar, e.first_name_ar,
              p.absence_days, p.mutuelle_da, p.oeuvre_social_da, p.other_deduction_da
       FROM payslips p
       JOIN payroll_runs r ON r.id = p.run_id AND r.is_deleted=0
       JOIN employees e ON e.id = p.employee_id AND e.is_deleted=0
       WHERE p.is_deleted=0 AND r.year=? AND r.month=?`,
      [year, month],
    );
    for (const slip of slips) {
      const worker = await loadWorkerForCalc(slip.employee_id);
      if (!worker) continue;
      const adj = adjOf(slip);
      const rend = await loadRendementMensuel(slip.employee_id, year, month);
      const paid = calcForWorker(worker, adj, {
        rendementMensuel: rend,
        valeurPoint: oldPt,
      });
      const due = calcForWorker(worker, adj, {
        rendementMensuel: rend,
        valeurPoint: newPt,
      });
      const name = `${slip.last_name_ar ?? ''} ${slip.first_name_ar ?? ''}`.trim() || '—';
      monthInputs.push({
        employeeId: slip.employee_id,
        matricule: (slip.matricule ?? '').trim() || slip.employee_id.slice(0, 8),
        fullName: name,
        year,
        month,
        paidSp: paid.salairePrincipal,
        paidPrimes: paid.totalPrimes,
        paidNet: paid.net,
        dueSp: due.salairePrincipal,
        duePrimes: due.totalPrimes,
        dueNet: due.net,
      });
    }
  }

  if (monthInputs.length === 0) return fail('rap.noData');

  const doc = buildRappelDocument({
    months: monthInputs,
    fromYear: options.fromYear,
    fromMonth: options.fromMonth,
    toYear: options.toYear,
    toMonth: options.toMonth,
    oldPointValue: oldPt,
    newPointValue: newPt,
    ordonnateurCode,
  });
  if (!doc) return fail('rap.noDelta');
  if (!(await openRappelPrint(doc, options.locale))) return fail('rap.printBlocked');
  return ok('rap.printOk', { count: doc.headcount, net: doc.totalDeltaNet });
}

export function defaultOldPointValue(): number {
  return POINT_VALUE_DA;
}
