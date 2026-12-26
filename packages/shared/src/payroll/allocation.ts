/**
 * المنح العائلية — r_allocation.fr3 (landscape list, paginated).
 * Amounts from engine: AF / salaire unique / majoration.
 */
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';
import { MANDAT_AR } from './mandatFr3';
import { payrollMonthNameAr } from './payrollMonthNames';
import { sortPaymentWorkers } from './sortPaymentWorkers';

export interface AllocationRowInput {
  fullName: string;
  gradeLabel: string;
  enfants: number;
  primeUnique: number;
  primeEnfant: number;
  majoration: number;
  isContractuel: boolean;
  indexNo?: number | null;
  degree?: string | number | null;
  postePoints?: number | null;
}

export interface AllocationRow {
  lineNo: number;
  fullName: string;
  gradeLabel: string;
  enfants: number;
  primeUnique: number;
  primeEnfant: number;
  majoration: number;
  mensuel: number;
  annuel: number;
}

export interface AllocationTotals {
  primeUnique: number;
  primeEnfant: number;
  majoration: number;
  mensuel: number;
  annuel: number;
}

export interface AllocationDocument {
  year: number;
  month: number;
  periodLabel: string;
  ordonnateurCode: string;
  employeesLabel_ar: string;
  employeesLabel_fr: string;
  org: OrgHeader;
  rows: AllocationRow[];
  totals: AllocationTotals;
  headcount: number;
  legacyFr3: string;
}

export const ALLOCATION_AR = {
  title: 'المنح العائلية',
  engagement: 'إلتزام الجدول الأصلي لسنة',
  ordonnateur: 'آمر بالصرف الثانوي',
  sheet: 'الورقة رقم 4',
  fullName: 'الإسم و اللقب',
  enfants: 'عدد الأبناء',
  primeUnique: 'الأجر الوحيد',
  primeEnfant: 'منحة الأبناء',
  majoration: 'القيمة القصوى',
  annuel: 'السنوي',
  mensuel: 'الشهري',
  lineNo: 'الرقم',
  total: 'المجموع',
  totalAll: 'المجموع الكلي',
  employeesTitulaire: 'المرسمون',
  employeesContractuel: 'المتعاقدون',
  employeesMixed: 'المستخدمون',
} as const;

export const ALLOCATION_FR = {
  title: 'Allocations familiales',
  engagement: 'Engagement tableau d’origine année',
  ordonnateur: 'Ordonnateur secondaire',
  sheet: 'Feuille n° 4',
  fullName: 'Nom et prénom',
  enfants: 'Nb enfants',
  primeUnique: 'Salaire unique',
  primeEnfant: 'Allocation enfants',
  majoration: 'Majoration',
  annuel: 'Annuel',
  mensuel: 'Mensuel',
  lineNo: 'N°',
  total: 'Total',
  totalAll: 'Total général',
  employeesTitulaire: 'Titulaires',
  employeesContractuel: 'Contractuels',
  employeesMixed: 'Agents',
} as const;

export type AllocationLabels = typeof ALLOCATION_AR | typeof ALLOCATION_FR;

export function allocationLabels(locale: 'ar' | 'fr'): AllocationLabels {
  return locale === 'fr' ? ALLOCATION_FR : ALLOCATION_AR;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function employeeMix(rows: AllocationRowInput[]): { ar: string; fr: string } {
  const anyTit = rows.some((r) => !r.isContractuel);
  const anyCont = rows.some((r) => r.isContractuel);
  if (anyTit && anyCont) {
    return { ar: ALLOCATION_AR.employeesMixed, fr: ALLOCATION_FR.employeesMixed };
  }
  if (anyCont) {
    return {
      ar: ALLOCATION_AR.employeesContractuel,
      fr: ALLOCATION_FR.employeesContractuel,
    };
  }
  return {
    ar: ALLOCATION_AR.employeesTitulaire,
    fr: ALLOCATION_FR.employeesTitulaire,
  };
}

/**
 * Build allocation list for one worker mix (tit / cont / mixed).
 * Includes rows with any positive family amount or children.
 */
export function buildAllocationDocument(opts: {
  rows: AllocationRowInput[];
  year: number;
  month: number;
  org?: Partial<OrgHeader>;
  ordonnateurCode?: string;
  periodLabel?: string;
}): AllocationDocument | null {
  const withAmt = opts.rows.filter(
    (r) =>
      round2(r.primeEnfant) > 0 ||
      round2(r.primeUnique) > 0 ||
      round2(r.majoration) > 0 ||
      r.enfants > 0,
  );
  if (withAmt.length === 0) return null;

  const sorted = sortPaymentWorkers(withAmt);
  const rows: AllocationRow[] = sorted.map((r, i) => {
    const mensuel = round2(r.primeUnique + r.primeEnfant + r.majoration);
    return {
      lineNo: i + 1,
      fullName: r.fullName,
      gradeLabel: r.gradeLabel,
      enfants: r.enfants,
      primeUnique: round2(r.primeUnique),
      primeEnfant: round2(r.primeEnfant),
      majoration: round2(r.majoration),
      mensuel,
      annuel: round2(mensuel * 12),
    };
  });

  const totals: AllocationTotals = {
    primeUnique: round2(rows.reduce((s, r) => s + r.primeUnique, 0)),
    primeEnfant: round2(rows.reduce((s, r) => s + r.primeEnfant, 0)),
    majoration: round2(rows.reduce((s, r) => s + r.majoration, 0)),
    mensuel: round2(rows.reduce((s, r) => s + r.mensuel, 0)),
    annuel: round2(rows.reduce((s, r) => s + r.annuel, 0)),
  };
  const mix = employeeMix(withAmt);
  const org: OrgHeader = { ...DEFAULT_ORG_HEADER, ...opts.org };

  return {
    year: opts.year,
    month: opts.month,
    periodLabel: opts.periodLabel ?? `${payrollMonthNameAr(opts.month)} ${opts.year}`,
    ordonnateurCode: opts.ordonnateurCode ?? MANDAT_AR.defaultOrdonnateurCode,
    employeesLabel_ar: mix.ar,
    employeesLabel_fr: mix.fr,
    org,
    rows,
    totals,
    headcount: rows.length,
    legacyFr3: 'r_allocation.fr3',
  };
}
