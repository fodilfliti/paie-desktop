/**
 * Shared payroll persistence helpers for draft/calculated runs.
 */
import {
  buildCalcPayslipLines,
  calculatePayslipReference,
  calculatePrimePoste,
  isMarriedForAllowances,
  isSingleForAllowances,
  type Filiere,
  type PayslipCalcResult,
} from '@paie/shared';
import { decodeDev, decodeFieldValue, encodeFieldValue } from '../../crypto/fieldCrypto';
import { queryAll, runSql } from '../../db/client';
import { scheduleAfterMutation } from '../sync';

export { decodeDev };
export { decodeFieldValue };

export function encodeDev(n: number): string {
  return `dev:${btoa(String(n))}`;
}

export function parseDa(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

export interface WorkerCalcRow {
  id: string;
  children_count: number | null;
  children_over_10: number | null;
  spouse_unemployed: number | null;
  filiere_code: string | null;
  employment_type?: string | null;
  payment_method_code?: string | null;
  marital_status: string | null;
  is_handicapped: number | null;
  status_code?: string | null;
  career_state?: string | null;
  category_no: number | null;
  echelon_index: number | null;
  base_index: number | null;
  poste_superieur_index: number | null;
  grade_name_ar: string | null;
  bank_account_enc?: string | null;
}

export interface SlipAdj {
  absence_days: number;
  mutuelle_da: number;
  oeuvre_social_da: number;
  other_deduction_da: number;
}

export function filiereOf(code: string | null | undefined): Filiere {
  if (code === 'technique' || code === 'administratif' || code === 'contractuel') return code;
  return 'administratif';
}

/** @deprecated use isMarriedForAllowances — kept for call sites */
export function marriedOf(marital: string | null | undefined): boolean {
  return isMarriedForAllowances(marital);
}

export async function loadWorkerForCalc(employeeId: string): Promise<WorkerCalcRow | null> {
  const rows = await queryAll<WorkerCalcRow>(
    `SELECT e.id, e.children_count, e.children_over_10, e.spouse_unemployed, e.filiere_code,
            e.employment_type, e.marital_status, e.is_handicapped, e.bank_account_enc,
            e.status_code, e.career_state,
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
     WHERE e.id=? AND e.is_deleted=0`,
    [employeeId],
  );
  return rows[0] ?? null;
}

export function calcForWorker(
  w: WorkerCalcRow,
  adj: SlipAdj,
  extras?: { rendementMensuel?: number; valeurPoint?: number },
): PayslipCalcResult {
  const married = isMarriedForAllowances(w.marital_status);
  return calculatePayslipReference({
    pointCategorie: Number(w.base_index ?? 498),
    pointEchelon: Number(w.echelon_index ?? 25),
    categoryNo: Number(w.category_no ?? 11),
    filiere: filiereOf(w.filiere_code),
    childrenCount: Number(w.children_count ?? 0),
    childrenOver10: Number(w.children_over_10 ?? 0),
    married,
    single: isSingleForAllowances(w.marital_status),
    spouseUnemployed: !!w.spouse_unemployed && married,
    isHandicapped: !!w.is_handicapped,
    gradeLabel: w.grade_name_ar,
    primePoste: calculatePrimePoste(w.poste_superieur_index),
    mutuelle: adj.mutuelle_da,
    oeuvreSocial: adj.oeuvre_social_da,
    autresPrelevements: adj.other_deduction_da,
    absenceDays: adj.absence_days,
    rendementMensuel: extras?.rendementMensuel ?? 0,
    valeurPoint: extras?.valeurPoint,
  });
}

/** Load monthly rendement share for employee in a given calendar month. */
export async function loadRendementMensuel(
  employeeId: string,
  year: number,
  month: number,
): Promise<number> {
  const quarter = Math.floor((month - 1) / 3) + 1;
  const rows = await queryAll<{ net_mensuel: number | null }>(
    `SELECT l.net_mensuel
     FROM rendement_lines l
     JOIN rendement_periods p ON p.id = l.period_id
     WHERE l.employee_id=? AND p.year=? AND p.quarter=?
       AND l.is_deleted=0 AND p.is_deleted=0
     LIMIT 1`,
    [employeeId, year, quarter],
  );
  return parseDa(rows[0]?.net_mensuel);
}

export async function persistPayslipCalc(
  runId: string,
  employeeId: string,
  calc: PayslipCalcResult,
  adj: SlipAdj,
  now = new Date().toISOString(),
): Promise<string> {
  const existing = await queryAll<{ id: string }>(
    `SELECT id FROM payslips WHERE run_id=? AND employee_id=? AND is_deleted=0 LIMIT 1`,
    [runId, employeeId],
  );
  let slipId = existing[0]?.id;
  if (!slipId) {
    slipId = crypto.randomUUID();
    await runSql(
      `INSERT INTO payslips (
        id, run_id, employee_id, base_salary_enc, iep_enc, gross_enc, ss_enc, taxable_enc, irg_enc, net_enc,
        absence_days, mutuelle_da, oeuvre_social_da, other_deduction_da,
        created_at, updated_at, is_deleted, is_synced
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`,
      [
        slipId,
        runId,
        employeeId,
        await encodeFieldValue(calc.sb),
        await encodeFieldValue(calc.iep),
        await encodeFieldValue(calc.baseImposable),
        await encodeFieldValue(calc.ss),
        await encodeFieldValue(calc.imposable),
        await encodeFieldValue(calc.irg),
        await encodeFieldValue(calc.net),
        adj.absence_days,
        adj.mutuelle_da,
        adj.oeuvre_social_da,
        adj.other_deduction_da,
        now,
        now,
      ],
    );
  } else {
    await runSql(
      `UPDATE payslips SET base_salary_enc=?, iep_enc=?, gross_enc=?, ss_enc=?, taxable_enc=?, irg_enc=?, net_enc=?,
        absence_days=?, mutuelle_da=?, oeuvre_social_da=?, other_deduction_da=?, updated_at=?, is_synced=0
       WHERE id=?`,
      [
        await encodeFieldValue(calc.sb),
        await encodeFieldValue(calc.iep),
        await encodeFieldValue(calc.baseImposable),
        await encodeFieldValue(calc.ss),
        await encodeFieldValue(calc.imposable),
        await encodeFieldValue(calc.irg),
        await encodeFieldValue(calc.net),
        adj.absence_days,
        adj.mutuelle_da,
        adj.oeuvre_social_da,
        adj.other_deduction_da,
        now,
        slipId,
      ],
    );
    await runSql(`UPDATE payslip_lines SET is_deleted=1, updated_at=? WHERE payslip_id=?`, [
      now,
      slipId,
    ]);
  }

  for (const line of buildCalcPayslipLines(calc)) {
    const lineId = crypto.randomUUID();
    await runSql(
      `INSERT INTO payslip_lines (
        id, payslip_id, code, label_ar, label_fr, line_kind, amount_enc, sort_order,
        created_at, updated_at, is_deleted, is_synced
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`,
      [
        lineId,
        slipId,
        line.code,
        line.label_ar,
        line.label_fr,
        line.line_kind,
        await encodeFieldValue(line.amount),
        line.sort_order,
        now,
        now,
      ],
    );
    scheduleAfterMutation('payslip_lines', lineId);
  }
  scheduleAfterMutation('payslips', slipId);
  scheduleAfterMutation('payroll_runs', runId);
  return slipId;
}
