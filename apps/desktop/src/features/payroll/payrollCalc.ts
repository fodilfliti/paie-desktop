/**
 * Shared payroll persistence helpers for draft/calculated runs.
 */
import {
  buildCalcPayslipLines,
  buildPayslipCalcFromArchiveLines,
  brutComptable,
  calculatePayslipReference,
  calculatePrimePoste,
  CONTRACTUEL_IEP_POINT_VALUE_DA,
  isMarriedForAllowances,
  isSingleForAllowances,
  liveCareerJoinSql,
  payFieldSql,
  payrollSnapshotJoinSql,
  snapshotFromLiveSql,
  resolvePayIndices,
  type CategoryScaleRow,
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
  payment_name_ar?: string | null;
  payment_name_fr?: string | null;
  marital_status: string | null;
  is_handicapped: number | null;
  status_code?: string | null;
  career_state?: string | null;
  category_no: number | null;
  echelon: number | null;
  echelon_index: number | null;
  base_index: number | null;
  poste_superieur_index: number | null;
  poste_name_ar?: string | null;
  regie_da?: number | null;
  grade_name_ar: string | null;
  bank_account_enc?: string | null;
  /** Joined scale row when available (for NULL career index fallback). */
  scale?: CategoryScaleRow | null;
}

export interface SlipAdj {
  absence_days: number;
  mutuelle_da: number;
  oeuvre_social_da: number;
  /** اقتطاعات الشهرية — سنة جارية (feeds engine autresPrelevements). */
  other_deduction_da: number;
  /** اقتطاعات الشهرية — سنة سابقة (R1 column; not double-counted in net). */
  monthly_ded_prior_year_da: number;
}

export function emptySlipAdj(): SlipAdj {
  return {
    absence_days: 0,
    mutuelle_da: 0,
    oeuvre_social_da: 0,
    other_deduction_da: 0,
    monthly_ded_prior_year_da: 0,
  };
}

export function slipAdjFromRow(row?: Partial<SlipAdj> | null): SlipAdj {
  return {
    absence_days: parseDa(row?.absence_days),
    mutuelle_da: parseDa(row?.mutuelle_da),
    oeuvre_social_da: parseDa(row?.oeuvre_social_da),
    other_deduction_da: parseDa(row?.other_deduction_da),
    monthly_ded_prior_year_da: parseDa(row?.monthly_ded_prior_year_da),
  };
}

export function filiereOf(
  code: string | null | undefined,
  gradeLabel?: string | null,
): Filiere {
  if (code === 'contractuel') return 'contractuel';
  if (code === 'technique') return 'technique';
  // Grade « تقني / أستغلال » under المرسمين — same rules as import mapParadoxFiliere
  const g = String(gradeLabel ?? '')
    .toLowerCase()
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/\u0640/g, '');
  if (g.includes('اعلام') || g.includes('informatic')) {
    /* Paradox paid IT techs as administratif (ISAA) */
  } else if (g.includes('تقن') || g.includes('tech') || g.includes('استغلال') || g.includes('exploitation')) {
    return 'technique';
  }
  if (code === 'administratif') return 'administratif';
  return 'administratif';
}

/** @deprecated use isMarriedForAllowances — kept for call sites */
export function marriedOf(marital: string | null | undefined): boolean {
  return isMarriedForAllowances(marital);
}

/**
 * SQL fragment: career + grade + payment + category scale for calc.
 * Pay fields come from the confirmed snapshot (`snap`) when the worker has one, else live
 * data — see packages/shared/src/payroll/payData.ts. RH edits stay pending until confirmed.
 */
export const WORKER_CALC_FROM_SQL = `
     FROM employees e
     ${liveCareerJoinSql('e', 'c')}
     ${payrollSnapshotJoinSql('e', 'snap')}
     LEFT JOIN ref_grade g ON g.id = ${payFieldSql('grade_id')} AND g.is_deleted=0
     LEFT JOIN ref_payment_method pm ON pm.id = ${payFieldSql('payment_method_id')} AND pm.is_deleted=0
     LEFT JOIN ref_category_scale s ON s.category_no = ${payFieldSql('category_no')} AND s.is_deleted=0`;

/**
 * Fragments for list/report queries over `employees e`: employment type, filière and payment
 * channel as payroll sees them (confirmed snapshot), so grouping matches the calculation.
 */
export const PAY_EMP_COLS_SQL = `${payFieldSql('employment_type')} AS employment_type, ${payFieldSql('filiere_code')} AS filiere_code`;
export const PAY_SNAP_JOIN_SQL = payrollSnapshotJoinSql('e', 'snap');
export const PAY_METHOD_JOIN_SQL = `LEFT JOIN ref_payment_method pm ON pm.id = ${payFieldSql('payment_method_id')} AND pm.is_deleted=0`;

export const PAY_BANK_JOIN_SQL = `LEFT JOIN ref_bank b ON b.id = e.bank_id AND b.is_deleted=0`;

export const PAY_BANK_COLS_SQL = `b.abr_ar AS bank_abr_ar, b.abr_fr AS bank_abr_fr, b.code AS bank_code, b.sort_order AS bank_sort_order`;

export function bankShortLabel(
  row: {
    bank_abr_ar?: string | null;
    bank_abr_fr?: string | null;
    bank_code?: string | null;
    payment_name_ar?: string | null;
    payment_name_fr?: string | null;
    payment_method_code?: string | null;
  },
  lang: 'ar' | 'fr',
): string | null {
  if (lang === 'fr') {
    return (
      (row.bank_abr_fr ?? '').trim() ||
      (row.bank_code ?? '').trim() ||
      (row.payment_name_fr ?? '').trim() ||
      (row.payment_method_code ?? '').trim() ||
      null
    );
  }
  return (
    (row.bank_abr_ar ?? '').trim() ||
    (row.bank_code ?? '').trim() ||
    (row.payment_name_ar ?? '').trim() ||
    (row.payment_method_code ?? '').trim() ||
    null
  );
}

export const WORKER_CALC_SELECT_SQL = `
SELECT e.id,
       ${payFieldSql('children_count')} AS children_count,
       ${payFieldSql('children_over_10')} AS children_over_10,
       ${payFieldSql('spouse_unemployed')} AS spouse_unemployed,
       ${payFieldSql('filiere_code')} AS filiere_code,
       ${payFieldSql('employment_type')} AS employment_type,
       ${payFieldSql('marital_status')} AS marital_status,
       ${payFieldSql('is_handicapped')} AS is_handicapped,
       ${payFieldSql('regie_da')} AS regie_da,
       ${payFieldSql('bank_account_enc')} AS bank_account_enc,
       e.status_code, e.career_state,
       pm.code AS payment_method_code,
       pm.name_ar AS payment_name_ar,
       pm.name_fr AS payment_name_fr,
       ${payFieldSql('category_no')} AS category_no,
       ${payFieldSql('echelon')} AS echelon,
       ${payFieldSql('echelon_index')} AS echelon_index,
       ${payFieldSql('base_index')} AS base_index,
       ${payFieldSql('poste_superieur_index')} AS poste_superieur_index,
       (SELECT p.name_ar FROM ref_poste_superieur p
         WHERE p.is_deleted=0 AND IFNULL(p.is_hidden,0)=0
           AND p.points = ${payFieldSql('poste_superieur_index')}
         LIMIT 1) AS poste_name_ar,
       g.name_ar AS grade_name_ar,
       s.base_index AS scale_base_index,
       s.e1 AS scale_e1, s.e2 AS scale_e2, s.e3 AS scale_e3, s.e4 AS scale_e4,
       s.e5 AS scale_e5, s.e6 AS scale_e6, s.e7 AS scale_e7, s.e8 AS scale_e8,
       s.e9 AS scale_e9, s.e10 AS scale_e10, s.e11 AS scale_e11, s.e12 AS scale_e12
`;

type WorkerCalcSqlRow = Omit<WorkerCalcRow, 'scale'> & {
  scale_base_index?: number | null;
  scale_e1?: number | null;
  scale_e2?: number | null;
  scale_e3?: number | null;
  scale_e4?: number | null;
  scale_e5?: number | null;
  scale_e6?: number | null;
  scale_e7?: number | null;
  scale_e8?: number | null;
  scale_e9?: number | null;
  scale_e10?: number | null;
  scale_e11?: number | null;
  scale_e12?: number | null;
};

export function mapWorkerCalcRow(row: WorkerCalcSqlRow): WorkerCalcRow {
  const scale: CategoryScaleRow | null =
    row.category_no != null && row.scale_base_index != null
      ? {
          category_no: Number(row.category_no),
          base_index: Number(row.scale_base_index),
          e1: row.scale_e1 ?? null,
          e2: row.scale_e2 ?? null,
          e3: row.scale_e3 ?? null,
          e4: row.scale_e4 ?? null,
          e5: row.scale_e5 ?? null,
          e6: row.scale_e6 ?? null,
          e7: row.scale_e7 ?? null,
          e8: row.scale_e8 ?? null,
          e9: row.scale_e9 ?? null,
          e10: row.scale_e10 ?? null,
          e11: row.scale_e11 ?? null,
          e12: row.scale_e12 ?? null,
        }
      : null;
  return {
    id: row.id,
    children_count: row.children_count,
    children_over_10: row.children_over_10,
    spouse_unemployed: row.spouse_unemployed,
    filiere_code: row.filiere_code,
    employment_type: row.employment_type,
    payment_method_code: row.payment_method_code,
    payment_name_ar: row.payment_name_ar ?? null,
    payment_name_fr: row.payment_name_fr ?? null,
    marital_status: row.marital_status,
    is_handicapped: row.is_handicapped,
    status_code: row.status_code,
    career_state: row.career_state,
    category_no: row.category_no,
    echelon: row.echelon ?? null,
    echelon_index: row.echelon_index,
    base_index: row.base_index,
    poste_superieur_index: row.poste_superieur_index,
    poste_name_ar: row.poste_name_ar ?? null,
    regie_da: row.regie_da ?? 0,
    grade_name_ar: row.grade_name_ar,
    bank_account_enc: row.bank_account_enc,
    scale,
  };
}

export async function loadWorkerForCalc(employeeId: string): Promise<WorkerCalcRow | null> {
  const rows = await queryAll<WorkerCalcSqlRow>(
    `${WORKER_CALC_SELECT_SQL}
     ${WORKER_CALC_FROM_SQL}
     WHERE e.id=? AND e.is_deleted=0`,
    [employeeId],
  );
  return rows[0] ? mapWorkerCalcRow(rows[0]) : null;
}

export function calcForWorker(
  w: WorkerCalcRow,
  adj: SlipAdj,
  extras?: { rendementMensuel?: number; valeurPoint?: number; valeurPointIep?: number },
): PayslipCalcResult {
  const married = isMarriedForAllowances(w.marital_status);
  const indices = resolvePayIndices(
    {
      base_index: w.base_index,
      echelon_index: w.echelon_index,
      category_no: w.category_no,
      echelon: w.echelon,
    },
    w.scale,
  );
  if (indices.usedHardcodedFallback && typeof console !== 'undefined') {
    console.warn(
      '[payroll] missing career indices; using hardcoded fallback',
      w.id,
      w.category_no,
      w.echelon,
    );
  }
  const filiere = filiereOf(w.filiere_code, w.grade_name_ar);
  return calculatePayslipReference({
    pointCategorie: indices.pointCategorie,
    pointEchelon: indices.pointEchelon,
    categoryNo: Number(w.category_no ?? 11),
    filiere,
    childrenCount: Number(w.children_count ?? 0),
    childrenOver10: Number(w.children_over_10 ?? 0),
    married,
    single: isSingleForAllowances(w.marital_status),
    spouseUnemployed: !!w.spouse_unemployed && married,
    isHandicapped: !!w.is_handicapped,
    gradeLabel: w.grade_name_ar,
    primePoste: calculatePrimePoste(w.poste_superieur_index),
    regie: Number(w.regie_da ?? 0),
    mutuelle: adj.mutuelle_da,
    oeuvreSocial: adj.oeuvre_social_da,
    autresPrelevements: adj.other_deduction_da,
    absenceDays: adj.absence_days,
    rendementMensuel: extras?.rendementMensuel ?? 0,
    valeurPoint: extras?.valeurPoint,
    // Paradox: contractuel BASE@45, IEP@18
    valeurPointIep:
      extras?.valeurPointIep ??
      (filiere === 'contractuel' ? CONTRACTUEL_IEP_POINT_VALUE_DA : undefined),
  });
}

/** Prefer Paradox-imported line amounts (paper) when present; else live engine. */
export async function calcForPayslipPreferArchive(
  payslipId: string,
  w: WorkerCalcRow,
  adj: SlipAdj,
  extras?: { rendementMensuel?: number; valeurPoint?: number; valeurPointIep?: number },
): Promise<PayslipCalcResult> {
  const rawLines = await queryAll<{ code: string; amount_enc: string | null }>(
    `SELECT code, amount_enc FROM payslip_lines
     WHERE payslip_id=? AND is_deleted=0`,
    [payslipId],
  );
  const lines: { code: string; amount: number }[] = [];
  for (const row of rawLines) {
    const plain = await decodeFieldValue(row.amount_enc);
    const amount = parseDa(plain);
    if (row.code) lines.push({ code: row.code, amount });
  }
  const archived = buildPayslipCalcFromArchiveLines(lines, {
    mutuelle: adj.mutuelle_da,
    oeuvreSocial: adj.oeuvre_social_da,
    autresPrelevements: adj.other_deduction_da,
    absenceDays: adj.absence_days,
  });
  if (archived) return archived;
  return calcForWorker(w, adj, extras);
}

/** Prior-year monthly ded for R1: in January, reuse December Y−1 الحسم when present. */
export async function loadMonthlyDedPriorYearDa(
  employeeId: string,
  year: number,
  month: number,
): Promise<number> {
  if (month !== 1) return 0;
  const rows = await queryAll<{ other_deduction_da: number | null }>(
    `SELECT p.other_deduction_da
     FROM payslips p
     JOIN payroll_runs r ON r.id = p.run_id
     WHERE p.employee_id=? AND r.year=? AND r.month=12
       AND p.is_deleted=0 AND r.is_deleted=0
     ORDER BY p.updated_at DESC
     LIMIT 1`,
    [employeeId, year - 1],
  );
  return Math.max(0, parseDa(rows[0]?.other_deduction_da));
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

/**
 * Workers without a confirmed snapshot (new hires) are snapshotted from live data at their
 * first calculation, so later RH edits become pending instead of silently changing pay.
 */
export async function ensurePayrollSnapshot(employeeId: string): Promise<void> {
  const have = await queryAll<{ n: number }>(
    `SELECT COUNT(*) AS n FROM employee_payroll_snapshot WHERE employee_id=? AND is_deleted=0`,
    [employeeId],
  );
  if (Number(have[0]?.n ?? 0) > 0) return;
  const now = new Date().toISOString();
  await runSql(snapshotFromLiveSql('e.id=?', 'missing'), [
    'auto-first-calc',
    now,
    now,
    now,
    employeeId,
  ]);
  scheduleAfterMutation('employee_payroll_snapshot', employeeId);
}

export async function persistPayslipCalc(
  runId: string,
  employeeId: string,
  calc: PayslipCalcResult,
  adj: SlipAdj,
  now = new Date().toISOString(),
  opts?: { reviveDeleted?: boolean },
): Promise<string | null> {
  await ensurePayrollSnapshot(employeeId);
  // UNIQUE(run_id, employee_id) applies even to soft-deleted rows — reuse that row.
  const existing = await queryAll<{ id: string; is_deleted: number | null }>(
    `SELECT id, is_deleted FROM payslips WHERE run_id=? AND employee_id=?
     ORDER BY is_deleted ASC LIMIT 1`,
    [runId, employeeId],
  );
  const row = existing[0];
  let slipId = row?.id;
  const wasDeleted = !!row && Number(row.is_deleted) !== 0;

  // Removed-from-month workers stay out unless explicitly re-added.
  if (wasDeleted && !opts?.reviveDeleted) {
    return null;
  }

  if (!slipId) {
    slipId = crypto.randomUUID();
    await runSql(
      `INSERT INTO payslips (
        id, run_id, employee_id, base_salary_enc, iep_enc, gross_enc, ss_enc, taxable_enc, irg_enc, net_enc,
        absence_days, mutuelle_da, oeuvre_social_da, other_deduction_da, monthly_ded_prior_year_da,
        created_at, updated_at, is_deleted, is_synced
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`,
      [
        slipId,
        runId,
        employeeId,
        await encodeFieldValue(calc.sb),
        await encodeFieldValue(calc.iep),
        await encodeFieldValue(brutComptable(calc)),
        await encodeFieldValue(calc.ss),
        await encodeFieldValue(calc.imposable),
        await encodeFieldValue(calc.irg),
        await encodeFieldValue(calc.net),
        adj.absence_days,
        adj.mutuelle_da,
        adj.oeuvre_social_da,
        adj.other_deduction_da,
        adj.monthly_ded_prior_year_da,
        now,
        now,
      ],
    );
  } else {
    await runSql(
      `UPDATE payslips SET base_salary_enc=?, iep_enc=?, gross_enc=?, ss_enc=?, taxable_enc=?, irg_enc=?, net_enc=?,
        absence_days=?, mutuelle_da=?, oeuvre_social_da=?, other_deduction_da=?, monthly_ded_prior_year_da=?,
        updated_at=?, is_deleted=0, is_synced=0
       WHERE id=?`,
      [
        await encodeFieldValue(calc.sb),
        await encodeFieldValue(calc.iep),
        await encodeFieldValue(brutComptable(calc)),
        await encodeFieldValue(calc.ss),
        await encodeFieldValue(calc.imposable),
        await encodeFieldValue(calc.irg),
        await encodeFieldValue(calc.net),
        adj.absence_days,
        adj.mutuelle_da,
        adj.oeuvre_social_da,
        adj.other_deduction_da,
        adj.monthly_ded_prior_year_da,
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

/**
 * Recalculate existing payslips for the given employees in open (`draft`/`calculated`) months
 * (or a single open `onlyRunId`). Used after confirming pay changes or closing quick-edit.
 */
export async function recalcWorkerSlipsInOpenMonths(
  employeeIds: readonly string[],
  onlyRunId?: string,
): Promise<number> {
  const ids = [...new Set(employeeIds.filter(Boolean))];
  if (ids.length === 0) return 0;
  const openRuns = onlyRunId
    ? await queryAll<{ id: string; year: number; month: number }>(
        `SELECT id, year, month FROM payroll_runs
         WHERE id=? AND is_deleted=0 AND status IN ('draft','calculated')`,
        [onlyRunId],
      )
    : await queryAll<{ id: string; year: number; month: number }>(
        `SELECT id, year, month FROM payroll_runs
         WHERE is_deleted=0 AND status IN ('draft','calculated')`,
      );
  if (openRuns.length === 0) return 0;
  const placeholders = ids.map(() => '?').join(',');
  let count = 0;
  const now = new Date().toISOString();
  for (const run of openRuns) {
    const slips = await queryAll<{
      id: string;
      employee_id: string;
      absence_days: number | null;
      mutuelle_da: number | null;
      oeuvre_social_da: number | null;
      other_deduction_da: number | null;
      monthly_ded_prior_year_da: number | null;
    }>(
      `SELECT id, employee_id, absence_days, mutuelle_da, oeuvre_social_da,
              other_deduction_da, monthly_ded_prior_year_da
       FROM payslips
       WHERE run_id=? AND employee_id IN (${placeholders}) AND is_deleted=0`,
      [run.id, ...ids],
    );
    for (const s of slips) {
      const worker = await loadWorkerForCalc(s.employee_id);
      if (!worker) continue;
      const adj = slipAdjFromRow(s);
      const rend = await loadRendementMensuel(s.employee_id, run.year, run.month);
      const calc = calcForWorker(worker, adj, { rendementMensuel: rend });
      const slipId = await persistPayslipCalc(run.id, s.employee_id, calc, adj, now);
      if (slipId) count += 1;
    }
  }
  return count;
}

/** Identity block for bulletin / décompte prints, from confirmed pay data. */
export function payslipPrintIdentity(
  worker: WorkerCalcRow,
  locale: 'ar' | 'fr',
): {
  maritalStatus: string | null;
  childrenCount: number | null;
  gradeLabel: string | null;
  posteLabel: string | null;
  postePoints: number | null;
  categoryNo: number | null;
  baseIndex: number | null;
  echelon: number | null;
  echelonIndex: number | null;
  paymentMethod: string | null;
} {
  const payment =
    (locale === 'fr' ? worker.payment_name_fr : worker.payment_name_ar)?.trim() ||
    worker.payment_method_code?.trim() ||
    null;
  const postePoints =
    worker.poste_superieur_index != null && worker.poste_superieur_index > 0
      ? worker.poste_superieur_index
      : null;
  return {
    maritalStatus: worker.marital_status,
    childrenCount: worker.children_count,
    gradeLabel: worker.grade_name_ar,
    posteLabel: postePoints != null ? (worker.poste_name_ar ?? String(postePoints)) : null,
    postePoints,
    categoryNo: worker.category_no,
    baseIndex: worker.base_index,
    echelon: worker.echelon,
    echelonIndex: worker.echelon_index,
    paymentMethod: payment,
  };
}
