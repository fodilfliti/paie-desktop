/**
 * بيان دفع مساهمة الضمان الاجتماعي 25% — multi-hawala (Excel لشهر…).
 * Child رقم حوالة per non-empty channel×corps line; parent = next after last child.
 */
import type { PayslipCalcResult } from './engine';
import { amountInWords } from './amountWords';
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';
import { CNAS_SS_EMPLOYER_RATE } from './cnasFr3';
import {
  filterSlipsForTresorSlice,
  padTresorMandatNo,
  TRESOR_SLICE_ORDER,
  type TresorSliceKey,
  type TresorWorkerKind,
} from './tresorSlices';
import type { PaymentChannel } from './paymentChannel';
import type { TresorMeta } from '../config/tresorSettings';
import { DEFAULT_TRESOR_META } from '../config/tresorSettings';
import { payrollSubjectAr, payrollSubjectFr } from './payrollMonthNames';

export interface TresorCnas25SlipInput {
  calc: PayslipCalcResult;
  paymentMethodCode: string | null | undefined;
  isContractuel: boolean;
}

export interface TresorCnas25Line {
  slice: TresorSliceKey;
  label_ar: string;
  label_fr: string;
  paymentAccount_ar: string;
  paymentAccount_fr: string;
  headcount: number;
  gross: number;
  patronal: number;
  hawalaNo: string;
}

export interface TresorCnas25Document {
  year: number;
  month: number;
  printDate: string;
  ordonnateurCode: string;
  parentHawalaNo: string;
  mandatDate: string;
  title_ar: string;
  title_fr: string;
  org: OrgHeader;
  lines: TresorCnas25Line[];
  totalPatronal: number;
  amountInWords_ar: string;
  amountInWords_fr: string;
  /** Next counter value after parent (for Admin persist). */
  hawalaNextAfter: number;
  meta?: TresorMeta;
  subject_ar?: string;
  subject_fr?: string;
}

export const TRESOR_CNAS25_AR = {
  title: 'بيان دفع مساهمة في الضمان الاجتماعي والتقاعد %25',
  titleSub: 'النفقات المفيدة على الميزانية العامة للدولة',
  parentHawala: 'رقم الحوالة',
  mandatDate: 'تاريخ الحوالة',
  ordonnateur: 'رمز الآمر بصرف',
  fiscalYear: 'سنة التيسير',
  paymentAccount: 'حساب الدفع',
  designation: 'التعيين',
  headcount: 'العدد',
  gross: 'الأجر الخاضع',
  patronal: 'مساهمة 25%',
  childHawala: 'رقم الحوالة',
  total: 'المجموع',
  amountWordsPrefix: 'اوقف هذا البيان بمبلغ ',
  tit: 'مرسمين',
  cont: 'متعاقدين',
  ccp: 'ح ب ج',
  tresor: 'الخزينة',
  banks: 'حساب بنكي',
} as const;

export const TRESOR_CNAS25_FR = {
  title: 'État de paiement cotisation sécurité sociale 25%',
  titleSub: 'Dépenses imputées sur le budget général de l’État',
  parentHawala: 'N° mandat parent',
  mandatDate: 'Date du mandat',
  ordonnateur: 'Code ordonnateur',
  fiscalYear: 'Exercice',
  paymentAccount: 'Compte de paiement',
  designation: 'Désignation',
  headcount: 'Effectif',
  gross: 'Assiette',
  patronal: 'Cotisation 25%',
  childHawala: 'N° mandat',
  total: 'Total',
  amountWordsPrefix: 'Arrêté le présent état à ',
  tit: 'Titulaires',
  cont: 'Contractuels',
  ccp: 'CCP',
  tresor: 'Trésor',
  banks: 'Banque',
} as const;

export function tresorCnas25Labels(locale: 'ar' | 'fr') {
  return locale === 'fr' ? TRESOR_CNAS25_FR : TRESOR_CNAS25_AR;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function sliceLabels(slice: TresorSliceKey): {
  ar: string;
  fr: string;
  accAr: string;
  accFr: string;
} {
  const corpsAr = slice.workerKind === 'contractuel' ? TRESOR_CNAS25_AR.cont : TRESOR_CNAS25_AR.tit;
  const corpsFr = slice.workerKind === 'contractuel' ? TRESOR_CNAS25_FR.cont : TRESOR_CNAS25_FR.tit;
  if (slice.channel === 'CCP') {
    return {
      ar: `${TRESOR_CNAS25_AR.ccp} ${corpsAr}`,
      fr: `${TRESOR_CNAS25_FR.ccp} ${corpsFr}`,
      accAr: `إشتراك … ${TRESOR_CNAS25_AR.ccp} ${corpsAr}`,
      accFr: `Cotisation CCP ${corpsFr}`,
    };
  }
  if (slice.channel === 'TRESOR') {
    return {
      ar: `${TRESOR_CNAS25_AR.tresor} ${corpsAr}`,
      fr: `${TRESOR_CNAS25_FR.tresor} ${corpsFr}`,
      accAr: `${TRESOR_CNAS25_AR.tresor} ${corpsAr}`,
      accFr: `Trésor ${corpsFr}`,
    };
  }
  return {
    ar: `${TRESOR_CNAS25_AR.banks} ${corpsAr}`,
    fr: `${TRESOR_CNAS25_FR.banks} ${corpsFr}`,
    accAr: `${TRESOR_CNAS25_AR.banks} ${corpsAr}`,
    accFr: `Banque ${corpsFr}`,
  };
}

/**
 * Build one multi-hawala CNAS 25% recap.
 * Children consume consecutive numbers from `hawalaStart`; parent = next after last child.
 */
export function buildTresorCnas25Document(opts: {
  slips: TresorCnas25SlipInput[];
  year: number;
  month: number;
  org?: Partial<OrgHeader>;
  printDate?: string;
  ordonnateurCode?: string;
  hawalaStart?: string | number;
  mandatDate?: string;
}): TresorCnas25Document | null {
  const org = { ...DEFAULT_ORG_HEADER, ...opts.org } as OrgHeader;
  const printDate =
    opts.printDate ??
    new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  const mandatDate = opts.mandatDate ?? printDate;
  const ordonnateurCode = opts.ordonnateurCode ?? '107413';
  let next = Number.parseInt(String(opts.hawalaStart ?? '1'), 10);
  if (!Number.isFinite(next) || next < 1) next = 1;

  const lines: TresorCnas25Line[] = [];
  for (const slice of TRESOR_SLICE_ORDER) {
    const group = filterSlipsForTresorSlice(opts.slips, slice);
    if (group.length === 0) continue;
    const gross = round2(
      group.reduce((s, x) => s + round2(x.calc.baseImposable), 0),
    );
    const patronal = round2(gross * CNAS_SS_EMPLOYER_RATE);
    if (patronal <= 0) continue;
    const lab = sliceLabels(slice);
    lines.push({
      slice,
      label_ar: lab.ar,
      label_fr: lab.fr,
      paymentAccount_ar: lab.accAr,
      paymentAccount_fr: lab.accFr,
      headcount: group.length,
      gross,
      patronal,
      hawalaNo: padTresorMandatNo(next),
    });
    next += 1;
  }

  if (lines.length === 0) return null;

  const parentHawalaNo = padTresorMandatNo(next);
  const hawalaNextAfter = next + 1;
  const totalPatronal = round2(lines.reduce((s, l) => s + l.patronal, 0));

  return {
    year: opts.year,
    month: opts.month,
    printDate,
    ordonnateurCode,
    parentHawalaNo,
    mandatDate,
    title_ar: TRESOR_CNAS25_AR.title,
    title_fr: TRESOR_CNAS25_FR.title,
    org,
    lines,
    totalPatronal,
    amountInWords_ar: amountInWords(totalPatronal, 'ar'),
    amountInWords_fr: amountInWords(totalPatronal, 'fr'),
    hawalaNextAfter,
  };
}

export interface TresorCnas25BayanSliceInput {
  workerKind: TresorWorkerKind;
  channel: PaymentChannel;
  mandatNo: string;
  slips: TresorCnas25SlipInput[];
}

/**
 * Group 7 photo: بيان 25% with one line per salary hawala (slice numbers),
 * parent = حوالة 14100. Does not consume extra hawala numbers.
 */
export function buildTresorCnas25BayanDocument(opts: {
  slices: TresorCnas25BayanSliceInput[];
  year: number;
  month: number;
  parentHawalaNo: string;
  mandatDate: string;
  org?: OrgHeader;
  meta?: TresorMeta;
}): TresorCnas25Document | null {
  const org = opts.org ?? DEFAULT_ORG_HEADER;
  const meta = opts.meta ?? DEFAULT_TRESOR_META;
  const lines: TresorCnas25Line[] = [];
  for (const slice of opts.slices) {
    if (slice.slips.length === 0) continue;
    const gross = round2(
      slice.slips.reduce((s, x) => s + round2(x.calc.baseImposable ?? 0), 0),
    );
    const patronal = round2(gross * CNAS_SS_EMPLOYER_RATE);
    if (patronal <= 0) continue;
    const lab = sliceLabels({
      workerKind: slice.workerKind,
      channel: slice.channel,
    });
    lines.push({
      slice: { workerKind: slice.workerKind, channel: slice.channel },
      label_ar: lab.ar,
      label_fr: lab.fr,
      paymentAccount_ar: lab.accAr,
      paymentAccount_fr: lab.accFr,
      headcount: slice.slips.length,
      gross,
      patronal,
      hawalaNo: padTresorMandatNo(slice.mandatNo),
    });
  }
  if (lines.length === 0) return null;

  const parentHawalaNo = padTresorMandatNo(opts.parentHawalaNo);
  const totalPatronal = round2(lines.reduce((s, l) => s + l.patronal, 0));
  const subject_ar = payrollSubjectAr(
    'دفع اشتراك ضمان اجتماعي لشهر ',
    opts.month,
    opts.year,
  );
  const subject_fr = payrollSubjectFr(
    'Paiement cotisation sécurité sociale ',
    opts.month,
    opts.year,
  );

  return {
    year: opts.year,
    month: opts.month,
    printDate: opts.mandatDate,
    ordonnateurCode: meta.ordonnateur_code,
    parentHawalaNo,
    mandatDate: opts.mandatDate,
    title_ar: TRESOR_CNAS25_AR.title,
    title_fr: TRESOR_CNAS25_FR.title,
    org,
    lines,
    totalPatronal,
    amountInWords_ar: amountInWords(totalPatronal, 'ar'),
    amountInWords_fr: amountInWords(totalPatronal, 'fr'),
    hawalaNextAfter: parseInt(parentHawalaNo, 10) + 1,
    meta,
    subject_ar,
    subject_fr,
  };
}
