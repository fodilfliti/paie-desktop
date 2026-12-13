/**
 * قائمة اقتطاعات الخدمات الاجتماعية — r_prelevements.fr3
 * Simple named list of œuvre sociale amounts (distinct from formal COS titre).
 */
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';
import { payrollMonthNameAr } from './payrollMonthNames';

export interface PrelevementsRowInput {
  matricule: string;
  lastName: string;
  firstName: string;
  amount: number;
}

export interface PrelevementsRow {
  lineNo: number;
  matricule: string;
  lastName: string;
  firstName: string;
  amount: number;
}

export interface PrelevementsDocument {
  year: number;
  month: number;
  periodLabel: string;
  org: OrgHeader;
  rows: PrelevementsRow[];
  total: number;
  headcount: number;
  legacyFr3: string;
}

export const PRELEVEMENTS_AR = {
  title: 'القائمة الإسمية للموظفين الخاصة باقتطاعات الخدمات الإجتماعية',
  lineNo: 'الرقم',
  lastName: 'اللقب',
  firstName: 'الإسم',
  matricule: 'الترقيم',
  amount: 'المبلغ المقتطع',
  total: 'المجموع',
} as const;

export const PRELEVEMENTS_FR = {
  title: 'Liste nominative — retenues œuvre sociale',
  lineNo: 'N°',
  lastName: 'Nom',
  firstName: 'Prénom',
  matricule: 'Matricule',
  amount: 'Montant retenu',
  total: 'Total',
} as const;

export type PrelevementsLabels = typeof PRELEVEMENTS_AR | typeof PRELEVEMENTS_FR;

export function prelevementsLabels(locale: 'ar' | 'fr'): PrelevementsLabels {
  return locale === 'fr' ? PRELEVEMENTS_FR : PRELEVEMENTS_AR;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

export function buildPrelevementsDocument(opts: {
  rows: PrelevementsRowInput[];
  year: number;
  month: number;
  org?: Partial<OrgHeader>;
  periodLabel?: string;
}): PrelevementsDocument | null {
  const withAmt = opts.rows.filter((r) => round2(r.amount) > 0);
  if (withAmt.length === 0) return null;

  const sorted = [...withAmt].sort((a, b) => a.lastName.localeCompare(b.lastName, 'ar'));
  const rows: PrelevementsRow[] = sorted.map((r, i) => ({
    lineNo: i + 1,
    matricule: r.matricule,
    lastName: r.lastName,
    firstName: r.firstName,
    amount: round2(r.amount),
  }));
  const total = round2(rows.reduce((s, r) => s + r.amount, 0));
  const org: OrgHeader = { ...DEFAULT_ORG_HEADER, ...opts.org };

  return {
    year: opts.year,
    month: opts.month,
    periodLabel:
      opts.periodLabel ?? `${payrollMonthNameAr(opts.month)} ${opts.year}`,
    org,
    rows,
    total,
    headcount: rows.length,
    legacyFr3: 'r_prelevements.fr3',
  };
}
