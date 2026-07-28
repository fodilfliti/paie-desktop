/**
 * Prime de rendement (trimestriel) — from paie_new `u_rendement_titulaire.pas`.
 *
 * brut_m = (SB + IEP) × note / 100
 * brut_t = brut_m × 3
 * SS = brut_t × 9%
 * IRG = (brut_t − SS) × 10%
 * abs = brut_t × jours / 90
 * net = round2(brut_t × 0.91 × 0.9) − abs
 */

function roundToCents(n: number): number {
  return Math.round(n * 100) / 100;
}

export type RendementQuarter = 1 | 2 | 3 | 4;

export interface RendementInput {
  /** Salaire de base (DA) */
  baseSalary: number;
  /** IEP (DA) */
  iep: number;
  /** Note de rendement (typically 0–40, default 30) */
  note: number;
  /** Days of absence in the quarter */
  absenceDays?: number;
}

export interface RendementResult {
  note: number;
  absenceDays: number;
  baseSalary: number;
  iep: number;
  brutMensuel: number;
  brutTrimestriel: number;
  ss: number;
  irg: number;
  absenceDeduction: number;
  totalDeductions: number;
  net: number;
  /** Monthly share of net (net / 3) — used on payslip prime_rend_m */
  netMensuel: number;
}

export function calculateRendement(input: RendementInput): RendementResult {
  const note = Math.max(0, input.note);
  const absenceDays = Math.max(0, input.absenceDays ?? 0);
  const baseSalary = Math.max(0, input.baseSalary);
  const iep = Math.max(0, input.iep);

  const brutMensuel = roundToCents(((baseSalary + iep) * note) / 100);
  const brutTrimestriel = roundToCents(brutMensuel * 3);
  const ss = roundToCents(brutTrimestriel * 0.09);
  const irg = roundToCents((brutTrimestriel - ss) * 0.1);
  const absenceDeduction = roundToCents((brutTrimestriel * absenceDays) / 90);
  const grossAfterRates = roundToCents(brutTrimestriel * 0.91 * 0.9);
  const net = roundToCents(grossAfterRates - absenceDeduction);
  const totalDeductions = roundToCents(ss + irg + absenceDeduction);

  return {
    note,
    absenceDays,
    baseSalary,
    iep,
    brutMensuel,
    brutTrimestriel,
    ss,
    irg,
    absenceDeduction,
    totalDeductions,
    net,
    netMensuel: roundToCents(net / 3),
  };
}

export function quarterLabelAr(q: RendementQuarter): string {
  const map: Record<RendementQuarter, string> = {
    1: 'الثلاثي الأول',
    2: 'الثلاثي الثاني',
    3: 'الثلاثي الثالث',
    4: 'الثلاثي الرابع',
  };
  return map[q];
}

export function quarterLabelFr(q: RendementQuarter): string {
  const map: Record<RendementQuarter, string> = {
    1: '1er trimestre',
    2: '2e trimestre',
    3: '3e trimestre',
    4: '4e trimestre',
  };
  return map[q];
}

/** Months belonging to a calendar quarter (1–12). */
export function monthsOfQuarter(q: RendementQuarter): [number, number, number] {
  const start = (q - 1) * 3 + 1;
  return [start, start + 1, start + 2];
}
