/**
 * قائمة اقتطاعات الخدمات الاجتماعية — r_prelevements.fr3
 * Named list of œuvre sociale amounts (distinct from the formal COS titre).
 */
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';
import { amountInWords } from './amountWords';
import { MANDAT_AR } from './mandatFr3';
import { payrollMonthNameAr } from './payrollMonthNames';
import { sortPaymentWorkers } from './sortPaymentWorkers';

export interface PrelevementsRowInput {
  matricule: string;
  lastName: string;
  firstName: string;
  amount: number;
  indexNo?: number | null;
  degree?: string | number | null;
  postePoints?: number | null;
}

export interface PrelevementsRow {
  lineNo: number;
  matricule: string;
  lastName: string;
  firstName: string;
  fullName: string;
  amount: number;
}

export interface PrelevementsDocument {
  year: number;
  month: number;
  periodLabel: string;
  ordonnateurCode: string;
  org: OrgHeader;
  rows: PrelevementsRow[];
  total: number;
  amountInWords_ar: string;
  amountInWords_fr: string;
  headcount: number;
  legacyFr3: string;
}

export const PRELEVEMENTS_AR = {
  title: 'اقتطاعات الخدمات الاجتماعية',
  ordonnateur: 'آمر بالصرف الثانوي',
  lineNo: 'الرقم',
  matricule: 'الترقيم',
  fullName: 'الاسم و اللقب',
  lastName: 'اللقب',
  firstName: 'الإسم',
  amount: 'المبلغ المقتطع',
  total: 'المجموع',
  totalAll: 'المجموع الكلي',
  amountWordsPrefix: 'اوقف بمبلغ قدره ',
} as const;

export const PRELEVEMENTS_FR = {
  title: 'Prélèvements des œuvres sociales',
  ordonnateur: 'Ordonnateur secondaire',
  lineNo: 'N°',
  matricule: 'Matricule',
  fullName: 'Nom et prénom',
  lastName: 'Nom',
  firstName: 'Prénom',
  amount: 'Montant retenu',
  total: 'Total',
  totalAll: 'Total général',
  amountWordsPrefix: 'Arrêté à ',
} as const;

export type PrelevementsLabels = typeof PRELEVEMENTS_AR | typeof PRELEVEMENTS_FR;

export function prelevementsLabels(locale: 'ar' | 'fr'): PrelevementsLabels {
  return locale === 'fr' ? PRELEVEMENTS_FR : PRELEVEMENTS_AR;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function fullNameOf(r: PrelevementsRowInput): string {
  return `${r.lastName} ${r.firstName}`.trim();
}

export function buildPrelevementsDocument(opts: {
  rows: PrelevementsRowInput[];
  year: number;
  month: number;
  org?: Partial<OrgHeader>;
  periodLabel?: string;
  ordonnateurCode?: string;
}): PrelevementsDocument | null {
  const withAmt = opts.rows.filter((r) => round2(r.amount) > 0);
  if (withAmt.length === 0) return null;

  const sorted = sortPaymentWorkers(
    withAmt.map((r) => ({
      ...r,
      fullName: fullNameOf(r),
    })),
  );
  const rows: PrelevementsRow[] = sorted.map((r, i) => ({
    lineNo: i + 1,
    matricule: r.matricule,
    lastName: r.lastName,
    firstName: r.firstName,
    fullName: r.fullName,
    amount: round2(r.amount),
  }));
  const total = round2(rows.reduce((s, r) => s + r.amount, 0));
  const org: OrgHeader = { ...DEFAULT_ORG_HEADER, ...opts.org };

  return {
    year: opts.year,
    month: opts.month,
    periodLabel:
      opts.periodLabel ?? `${payrollMonthNameAr(opts.month)} ${opts.year}`,
    ordonnateurCode: opts.ordonnateurCode ?? MANDAT_AR.defaultOrdonnateurCode,
    org,
    rows,
    total,
    amountInWords_ar: amountInWords(total, 'ar'),
    amountInWords_fr: amountInWords(total, 'fr'),
    headcount: rows.length,
    legacyFr3: 'r_prelevements.fr3',
  };
}
