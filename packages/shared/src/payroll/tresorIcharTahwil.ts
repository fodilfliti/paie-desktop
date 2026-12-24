/**
 * R5 إشعار بالتحويل — COS institutional transfer notice (A4 landscape).
 * One page per slice when sum(oeuvreSocial) > 0.
 */
import { amountInWords } from './amountWords';
import { payrollMonthYearAr, payrollMonthYearFr } from './payrollMonthNames';
import type { OrgHeader } from '../config/orgHeader';
import { DEFAULT_ORG_HEADER } from '../config/orgHeader';
import {
  formatSubProgramCell,
  type TresorMeta,
} from '../config/tresorSettings';
import { padTresorMandatNo, paymentModeLabel } from './tresorSlices';
import {
  tresorFormPackFromMeta,
  type TresorFormPackMeta,
} from './tresorFormHeaderHtml';

export interface TresorIcharSlipInput {
  oeuvreSocial: number;
}

export interface TresorIcharDocument {
  year: number;
  month: number;
  printDate: string;
  ordonnateurCode: string;
  mandatNo: string;
  mandatDate: string;
  employeesLabel_ar: string;
  employeesLabel_fr: string;
  subject_ar: string;
  subject_fr: string;
  paymentMode_ar: string;
  paymentMode_fr: string;
  bankLabel_ar: string;
  bankLabel_fr: string;
  beneficiary_ar: string;
  beneficiary_fr: string;
  creditorAccount: string;
  subProgram_ar: string;
  subProgram_fr: string;
  netAmount: number;
  /** Slips with oeuvreSocial &gt; 0 this month (people with COS debt/retenue). */
  debtorCount: number;
  reference_ar: string;
  reference_fr: string;
  pack: TresorFormPackMeta;
  org: OrgHeader;
  amountInWords_ar: string;
  amountInWords_fr: string;
}

export const TRESOR_ICHAR_AR = {
  title: 'إشعار بالتحويل',
  titleSub: 'النفقات المقيدة على الميزانية العامة للدولة',
  beneficiary: 'تحديد المستفيد',
  creditorAccount: 'رقم حساب الدائن',
  subProgram: 'البرنامج الفرعي',
  netAmount: 'المبلغ الصافي للدفع',
  accountantDed: 'اقتطاعات المحاسب العمومي',
  reference: 'المرجع والملاحظة',
  amountWordsPrefix: 'اوقف هذا الاشعار بالتحويل بمبلغ صافي قدره ',
  /** Companion page 2 amount label (was المجموع). */
  amount: 'المبلغ',
  debtorCount: 'عدد المقتطعين',
  subjectCos: 'دفع الاقتطاعات الفردية للجنة الخدمات الاجتماعية',
  referencePrefix: 'لشهر ',
} as const;

export const TRESOR_ICHAR_FR = {
  title: 'Avis de virement',
  titleSub: 'Dépenses imputées sur le budget général de l’État',
  beneficiary: 'Bénéficiaire',
  creditorAccount: 'N° compte créditeur',
  subProgram: 'Sous-programme',
  netAmount: 'Montant net à payer',
  accountantDed: 'Retenues du comptable public',
  reference: 'Référence et observations',
  amountWordsPrefix: 'Arrêté le présent avis de virement au montant net de ',
  amount: 'Montant',
  debtorCount: 'Nombre de retenus',
  subjectCos: 'Paiement des cotisations individuelles au comité des œuvres sociales',
  referencePrefix: 'Mois ',
} as const;

export function tresorIcharLabels(locale: 'ar' | 'fr') {
  return locale === 'fr' ? TRESOR_ICHAR_FR : TRESOR_ICHAR_AR;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

/** Build R5 COS إشعار for one dossier slice. Returns null when COS total is zero. */
export function buildTresorIcharDocument(opts: {
  slips: TresorIcharSlipInput[];
  year: number;
  month: number;
  org?: Partial<OrgHeader>;
  meta: TresorMeta;
  mandatNo: string;
  mandatDate: string;
  subject_ar: string;
  subject_fr: string;
  paymentMode_ar: string;
  paymentMode_fr: string;
  employeesLabel_ar: string;
  employeesLabel_fr: string;
  bankLabel_ar: string;
  bankLabel_fr: string;
  printDate?: string;
}): TresorIcharDocument | null {
  const debtorCount = opts.slips.filter((s) => round2(s.oeuvreSocial) > 0).length;
  const total = round2(
    opts.slips.reduce((a, s) => a + round2(s.oeuvreSocial), 0),
  );
  if (total <= 0) return null;

  const org = { ...DEFAULT_ORG_HEADER, ...opts.org } as OrgHeader;
  const printDate =
    opts.printDate ??
    new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  // COS transfer notice settles through the Trésor only, regardless of salary channel.
  const tresorModeAr = paymentModeLabel('TRESOR', 'ar');
  const tresorModeFr = paymentModeLabel('TRESOR', 'fr');
  const pack = tresorFormPackFromMeta(opts.meta, {
    mandatNo: opts.mandatNo,
    mandatDate: opts.mandatDate,
    subject_ar: TRESOR_ICHAR_AR.subjectCos,
    subject_fr: TRESOR_ICHAR_FR.subjectCos,
    paymentMode_ar: tresorModeAr,
    paymentMode_fr: tresorModeFr,
  });

  return {
    year: opts.year,
    month: opts.month,
    printDate,
    ordonnateurCode: opts.meta.ordonnateur_code,
    mandatNo: padTresorMandatNo(opts.mandatNo),
    mandatDate: opts.mandatDate,
    employeesLabel_ar: opts.employeesLabel_ar,
    employeesLabel_fr: opts.employeesLabel_fr,
    subject_ar: TRESOR_ICHAR_AR.subjectCos,
    subject_fr: TRESOR_ICHAR_FR.subjectCos,
    paymentMode_ar: tresorModeAr,
    paymentMode_fr: tresorModeFr,
    bankLabel_ar: tresorModeAr,
    bankLabel_fr: tresorModeFr,
    beneficiary_ar: opts.meta.cos_committee_ar,
    beneficiary_fr: opts.meta.cos_committee_fr,
    creditorAccount: (opts.meta.cos_account ?? '').trim(),
    subProgram_ar: formatSubProgramCell(opts.meta, 'ar'),
    subProgram_fr: formatSubProgramCell(opts.meta, 'fr'),
    netAmount: total,
    debtorCount,
    reference_ar: `${TRESOR_ICHAR_AR.referencePrefix}${payrollMonthYearAr(opts.month, opts.year)}`,
    reference_fr: `${TRESOR_ICHAR_FR.referencePrefix}${payrollMonthYearFr(opts.month, opts.year)}`,
    pack,
    org,
    amountInWords_ar: amountInWords(total, 'ar'),
    amountInWords_fr: amountInWords(total, 'fr'),
  };
}
