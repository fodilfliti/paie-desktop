/**
 * Group 7 — سند الإيرادات 25% (employeur) for the whole month.
 * Same family as the per-slice 9% سند, but one document for all 6 types
 * and only the employer 25% line (no employee 9%).
 */
import { amountInWords } from './amountWords';
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';
import {
  DEFAULT_TRESOR_META,
  formatTresorActivityCell,
  formatTresorSubActivityCell,
  type TresorMeta,
} from '../config/tresorSettings';
import { CNAS_SS_EMPLOYER_RATE } from './cnasFr3';
import { payrollMonthYearAr, payrollMonthYearFr } from './payrollMonthNames';
import { padTresorMandatNo } from './tresorSlices';
import type { TresorRecapSlipInput } from './tresorMandatRecap';

function round2(n: number): number {
  const x = Number(n);
  if (!Number.isFinite(x)) return 0;
  return Math.round(x * 100) / 100;
}

export interface TresorCnas25SanadDocument {
  year: number;
  month: number;
  periodLabel_ar: string;
  periodLabel_fr: string;
  printDate: string;
  mandatNo: string;
  mandatDate: string;
  ordonnateurCode: string;
  chapitre: string;
  accountNo: string;
  org: OrgHeader;
  meta: TresorMeta;
  headcount: number;
  patronal: number;
  total: number;
  amountInWords_ar: string;
  amountInWords_fr: string;
  subject_ar: string;
  subject_fr: string;
  activity_ar: string;
  activity_fr: string;
  subActivity: string;
}

export function buildTresorCnas25SanadDocument(opts: {
  slips: TresorRecapSlipInput[];
  year: number;
  month: number;
  mandatNo: string;
  mandatDate: string;
  org?: OrgHeader;
  meta?: TresorMeta;
  /** Optional pre-computed total (e.g. sum of per-slice 25% lines) so all 25% reports match to the centime. */
  amountOverride?: number;
}): TresorCnas25SanadDocument | null {
  const slips = opts.slips.filter((s) => s.calc);
  if (slips.length === 0) return null;

  const org = opts.org ?? DEFAULT_ORG_HEADER;
  const meta = opts.meta ?? DEFAULT_TRESOR_META;
  let base = 0;
  for (const s of slips) {
    base = round2(base + (s.calc.baseImposable ?? 0));
  }
  const patronal =
    opts.amountOverride != null && Number.isFinite(opts.amountOverride)
      ? round2(opts.amountOverride)
      : round2(base * CNAS_SS_EMPLOYER_RATE);
  if (patronal <= 0) return null;

  const mandatNo = padTresorMandatNo(opts.mandatNo);
  const periodAr = payrollMonthYearAr(opts.month, opts.year);
  const periodFr = payrollMonthYearFr(opts.month, opts.year);

  return {
    year: opts.year,
    month: opts.month,
    periodLabel_ar: periodAr,
    periodLabel_fr: periodFr,
    printDate: opts.mandatDate,
    mandatNo,
    mandatDate: opts.mandatDate,
    ordonnateurCode: meta.ordonnateur_code,
    chapitre: meta.cnas_beneficiary_account || '4418100000',
    accountNo: meta.cnas_account || meta.cnas_beneficiary_account || '',
    org,
    meta,
    headcount: slips.length,
    patronal,
    total: patronal,
    amountInWords_ar: amountInWords(patronal, 'ar'),
    amountInWords_fr: amountInWords(patronal, 'fr'),
    subject_ar: `دفع مساهمة لهيئة الضمان الاجتماعي — مرتب شهر ${periodAr}`,
    subject_fr: `Paiement de la contribution à l’organisme de sécurité sociale — salaires ${periodFr}`,
    activity_ar: formatTresorActivityCell(meta, 'ar'),
    activity_fr: formatTresorActivityCell(meta, 'fr'),
    subActivity: formatTresorSubActivityCell(meta),
  };
}
