/**
 * Group 7 — حوالة 14100 (CNAS employer share for the month).
 * One hawala for the whole month (all non-empty types: titulaire + contractuel).
 * Amount = 25% × Σ base imposable. Dedicated one-table print (not T1 nafaqat).
 */
import { amountInWords } from './amountWords';
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';
import { DEFAULT_TRESOR_META, type TresorMeta } from '../config/tresorSettings';
import { CNAS_SS_EMPLOYER_RATE } from './cnasFr3';
import { payrollSubjectAr, payrollSubjectFr } from './payrollMonthNames';
import { padTresorMandatNo } from './tresorSlices';
import type { TresorRecapDocument, TresorRecapSlipInput } from './tresorMandatRecap';

function round2(n: number): number {
  const x = Number(n);
  if (!Number.isFinite(x)) return 0;
  return Math.round(x * 100) / 100;
}

export function tresorCnas14100Article(meta?: TresorMeta): string {
  const raw = (meta?.article_ss ?? DEFAULT_TRESOR_META.article_ss).trim();
  return raw || '14100/14000';
}

export function buildTresorCnas14100Document(opts: {
  slips: TresorRecapSlipInput[];
  year: number;
  month: number;
  mandatNo: string;
  mandatDate: string;
  org?: OrgHeader;
  meta?: TresorMeta;
  /** Optional pre-computed total (e.g. sum of per-slice 25% lines) so all 25% reports match to the centime. */
  amountOverride?: number;
}): TresorRecapDocument | null {
  const slips = opts.slips.filter((s) => s.calc);
  if (slips.length === 0) return null;

  const org = opts.org ?? DEFAULT_ORG_HEADER;
  const meta = opts.meta ?? DEFAULT_TRESOR_META;
  let base = 0;
  for (const s of slips) {
    base = round2(base + (s.calc.baseImposable ?? 0));
  }
  const amount =
    opts.amountOverride != null && Number.isFinite(opts.amountOverride)
      ? round2(opts.amountOverride)
      : round2(base * CNAS_SS_EMPLOYER_RATE);
  if (amount <= 0) return null;

  const article = tresorCnas14100Article(meta);
  const account = meta.cnas_beneficiary_account || '4418100000';
  const monthAr = payrollSubjectAr('', opts.month, opts.year).trim();
  const monthFr = payrollSubjectFr('', opts.month, opts.year).trim();
  const subject_ar = `دفع مستحقات هيئة الضمان الاجتماعي مرتب شهر ${monthAr}`;
  const subject_fr = `Paiement cotisations sécurité sociale — salaires ${monthFr} (titulaires et contractuels)`;
  const note_ar = payrollSubjectAr(
    'دفع المساهمة للضمان الاجتماعي مرتب شهر ',
    opts.month,
    opts.year,
  );
  const today = new Date();
  const printDate = `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(2, '0')}/${today.getFullYear()}`;
  const mandatNo = padTresorMandatNo(opts.mandatNo);

  return {
    year: opts.year,
    month: opts.month,
    mandatNo,
    mandatDate: opts.mandatDate || printDate,
    printDate,
    paymentMode: 'الخزينة العمومية',
    beneficiaryCount: 1,
    workerKind_ar: 'مرسمين و متعاقدين',
    workerKind_fr: 'Titulaires et contractuels',
    subject_ar,
    subject_fr,
    org,
    meta,
    articleSalary: 0,
    articleIndemnity: 0,
    articleFamily: 0,
    gross: amount,
    ssEmployee: 0,
    ssEmployer: amount,
    irg: 0,
    oeuvreSocial: 0,
    mutuelle: 0,
    otherDed: 0,
    totalRetenues: 0,
    net: amount,
    netCcp: 0,
    netTresor: 0,
    netBanks: 0,
    netChannelLines: [
      { label: 'هيئة الضمان الاجتماعي', amount },
    ],
    budgetLines: [
      {
        note: note_ar,
        leftAmount: amount,
        beneficiaryAccount: account,
        beneficiaryLabel_ar: 'هيئة الضمان الاجتماعي',
        beneficiaryLabel_fr: 'Organisme de sécurité sociale',
        rightAmount: amount,
        imputation: article,
      },
    ],
    amountInWords_ar: amountInWords(amount, 'ar'),
    amountInWords_fr: amountInWords(amount, 'fr'),
  };
}
