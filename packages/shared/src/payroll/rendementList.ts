/**
 * حالة المستفيدين من منحة المردودية الفردية — r_rendement.fr3
 * Landscape A3-style quarterly PRI beneficiary list.
 */
import { amountInWords } from './amountWords';
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';
import {
  quarterLabelAr,
  quarterLabelFr,
  type RendementQuarter,
} from './rendement';

/** Legacy footer: 25% employer share of brut trimestriel. */
export const RENDEMENT_LIST_EMPLOYER_RATE = 0.25;

export const RENDEMENT_LIST_ORDONNATEUR = '107413';

export interface RendementListRowInput {
  matricule: string;
  fullName: string;
  gradeLabel: string;
  note: number;
  categoryNo: string;
  baseIndex: string;
  echelon: string;
  maritalStatus: string;
  brutMensuel: number;
  brutTrimestriel: number;
  ss: number;
  irg: number;
  net: number;
}

export interface RendementListRow {
  lineNo: number;
  matricule: string;
  fullName: string;
  gradeLabel: string;
  note: string;
  categoryNo: string;
  baseIndex: string;
  echelon: string;
  maritalStatus: string;
  brutMensuel: number;
  brutTrimestriel: number;
  ss: number;
  irg: number;
  net: number;
}

export interface RendementListTotals {
  brutMensuel: number;
  brutTrimestriel: number;
  ss: number;
  irg: number;
  net: number;
  employerShare: number;
  brutWithEmployer: number;
}

export interface RendementListDocument {
  org: OrgHeader;
  year: number;
  quarter: RendementQuarter;
  quarterLabel_ar: string;
  quarterLabel_fr: string;
  printDate: string;
  ordonnateurCode: string;
  paymentMode_ar: string;
  paymentMode_fr: string;
  employeesLabel_ar: string;
  employeesLabel_fr: string;
  rows: RendementListRow[];
  totals: RendementListTotals;
  amountInWords_ar: string;
  amountInWords_fr: string;
  headcount: number;
  legacyFr3: string;
}

export const RENDEMENT_LIST_AR = {
  title: 'حالة المستفيدين من منحة\n31.12 المردودية الفردية',
  fiscalYear: 'السنة المالية',
  quarter: 'الثلاثي',
  date: 'التاريخ',
  ordonnateur: 'الأمر بالصرف',
  employeesSection: 'قسم المستخدمين',
  paymentMode: 'طريقة التسديد',
  lineNo: 'الرقم',
  matricule: 'الترقيم',
  designation: 'تعيين المستخدمين',
  grade: 'الرتبة',
  note: 'النقطة',
  category: 'الصنف / ن.إ',
  echelon: 'الدرجة / ن.إ',
  marital: 'الحالة العائلية',
  brutMensuel: 'الراتب الأساسي الشهري الخام',
  brutTri: 'مردودية 3 أشهر خام',
  ss: 'مبلغ الضمان الاجتماعي بنسبة 9٪',
  irg: 'ضريبة الدخل بنسبة 10',
  net: 'المردودية الصافية',
  employer25: 'مساهمات صاحب العمل بنسبة 25٪',
  totalWithEmployer: 'المجموع مع حصة صاحب العمل',
  amountWords: 'حدد مبلغ هذه القائمة ب',
} as const;

export const RENDEMENT_LIST_FR = {
  title: 'État des bénéficiaires de la prime\n31.12 de rendement individuelle',
  fiscalYear: 'Année',
  quarter: 'Trimestre',
  date: 'Date',
  ordonnateur: 'Ordonnateur',
  employeesSection: 'Personnel',
  paymentMode: 'Mode de paiement',
  lineNo: 'N°',
  matricule: 'Matricule',
  designation: 'Agent',
  grade: 'Grade',
  note: 'Note',
  category: 'Catégorie / I.B',
  echelon: 'Échelon',
  marital: 'Situation familiale',
  brutMensuel: 'SP mensuel brut',
  brutTri: 'P.R.I brut (3 mois)',
  ss: 'SS 9%',
  irg: 'IRG 10%',
  net: 'Net à payer',
  employer25: 'Part employeur (25%)',
  totalWithEmployer: 'Total avec part employeur',
  amountWords: 'Arrête le montant de la présente liste à',
} as const;

export type RendementListLabels =
  | typeof RENDEMENT_LIST_AR
  | typeof RENDEMENT_LIST_FR;

export function rendementListLabels(locale: 'ar' | 'fr'): RendementListLabels {
  return locale === 'fr' ? RENDEMENT_LIST_FR : RENDEMENT_LIST_AR;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function sumTotals(rows: RendementListRow[]): RendementListTotals {
  const brutMensuel = round2(rows.reduce((s, r) => s + r.brutMensuel, 0));
  const brutTrimestriel = round2(rows.reduce((s, r) => s + r.brutTrimestriel, 0));
  const ss = round2(rows.reduce((s, r) => s + r.ss, 0));
  const irg = round2(rows.reduce((s, r) => s + r.irg, 0));
  const net = round2(rows.reduce((s, r) => s + r.net, 0));
  const employerShare = round2(brutTrimestriel * RENDEMENT_LIST_EMPLOYER_RATE);
  return {
    brutMensuel,
    brutTrimestriel,
    ss,
    irg,
    net,
    employerShare,
    brutWithEmployer: round2(brutTrimestriel + employerShare),
  };
}

export function buildRendementListDocument(opts: {
  year: number;
  quarter: RendementQuarter;
  rows: RendementListRowInput[];
  org?: Partial<OrgHeader>;
  printDate?: string;
  paymentMode_ar?: string;
  paymentMode_fr?: string;
  employeesLabel_ar?: string;
  employeesLabel_fr?: string;
  ordonnateurCode?: string;
}): RendementListDocument | null {
  if (opts.rows.length === 0) return null;
  const org: OrgHeader = { ...DEFAULT_ORG_HEADER, ...opts.org };
  const printDate =
    opts.printDate ??
    new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  const rows: RendementListRow[] = opts.rows.map((r, i) => ({
    lineNo: i + 1,
    matricule: r.matricule,
    fullName: r.fullName,
    gradeLabel: r.gradeLabel || '—',
    note: Number.isFinite(r.note) ? String(r.note) : '',
    categoryNo: r.categoryNo,
    baseIndex: r.baseIndex,
    echelon: r.echelon,
    maritalStatus: r.maritalStatus || '—',
    brutMensuel: round2(r.brutMensuel),
    brutTrimestriel: round2(r.brutTrimestriel),
    ss: round2(r.ss),
    irg: round2(r.irg),
    net: round2(r.net),
  }));
  const totals = sumTotals(rows);
  return {
    org,
    year: opts.year,
    quarter: opts.quarter,
    quarterLabel_ar: quarterLabelAr(opts.quarter),
    quarterLabel_fr: quarterLabelFr(opts.quarter),
    printDate,
    ordonnateurCode: opts.ordonnateurCode ?? RENDEMENT_LIST_ORDONNATEUR,
    paymentMode_ar: opts.paymentMode_ar ?? '—',
    paymentMode_fr: opts.paymentMode_fr ?? '—',
    employeesLabel_ar: opts.employeesLabel_ar ?? 'مستخدمون',
    employeesLabel_fr: opts.employeesLabel_fr ?? 'Agents',
    rows,
    totals,
    amountInWords_ar: amountInWords(totals.net, 'ar'),
    amountInWords_fr: amountInWords(totals.net, 'fr'),
    headcount: rows.length,
    legacyFr3: 'r_rendement.fr3',
  };
}
