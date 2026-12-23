/**
 * إشعار بالتحويل — bank avis (Paie_old etat05 → QReport051V).
 * BANKS slices only: one half-page A4 landscape avis per worker (grouped by bank),
 * paired two per sheet with a dashed cut line across the middle.
 */
import { amountInWords } from './amountWords';
import { payrollMonthYearAr, payrollMonthYearFr } from './payrollMonthNames';
import type { OrgHeader } from '../config/orgHeader';
import { DEFAULT_ORG_HEADER } from '../config/orgHeader';
import { formatSubProgramCell, type TresorMeta } from '../config/tresorSettings';
import { padTresorMandatNo } from './tresorSlices';
import { tresorFormPackFromMeta, type TresorFormPackMeta } from './tresorFormHeaderHtml';
import { sortPaymentWorkers } from './sortPaymentWorkers';
import { TRESOR_ICHAR_AR, TRESOR_ICHAR_FR } from './tresorIcharTahwil';

export interface TresorBankAvisSlipInput {
  fullName: string;
  account?: string | null;
  net: number;
  indexNo?: number | null;
  degree?: string | number | null;
  postePoints?: number | null;
}

export interface TresorBankAvisGroupInput {
  bankLabel_ar: string;
  bankLabel_fr: string;
  slips: TresorBankAvisSlipInput[];
}

export interface TresorBankAvisDocument {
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
  subProgram_ar: string;
  subProgram_fr: string;
  reference_ar: string;
  reference_fr: string;
  pack: TresorFormPackMeta;
  org: OrgHeader;
  beneficiary: string;
  account: string;
  amount: number;
  amountInWords_ar: string;
  amountInWords_fr: string;
}

export const TRESOR_BANK_AVIS_AR = TRESOR_ICHAR_AR;
export const TRESOR_BANK_AVIS_FR = TRESOR_ICHAR_FR;

export function tresorBankAvisLabels(locale: 'ar' | 'fr') {
  return locale === 'fr' ? TRESOR_BANK_AVIS_FR : TRESOR_BANK_AVIS_AR;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

/** One half-page avis per positive-net worker, ordered by bank then worker sort. */
export function buildTresorBankAvisDocuments(opts: {
  groups: TresorBankAvisGroupInput[];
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
  printDate?: string;
}): TresorBankAvisDocument[] {
  const org = { ...DEFAULT_ORG_HEADER, ...opts.org } as OrgHeader;
  const printDate =
    opts.printDate ?? new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  const pack = tresorFormPackFromMeta(opts.meta, {
    mandatNo: opts.mandatNo,
    mandatDate: opts.mandatDate,
    subject_ar: opts.subject_ar,
    subject_fr: opts.subject_fr,
    paymentMode_ar: opts.paymentMode_ar,
    paymentMode_fr: opts.paymentMode_fr,
  });
  const base = {
    year: opts.year,
    month: opts.month,
    printDate,
    ordonnateurCode: opts.meta.ordonnateur_code,
    mandatNo: padTresorMandatNo(opts.mandatNo),
    mandatDate: opts.mandatDate,
    employeesLabel_ar: opts.employeesLabel_ar,
    employeesLabel_fr: opts.employeesLabel_fr,
    subject_ar: opts.subject_ar,
    subject_fr: opts.subject_fr,
    paymentMode_ar: opts.paymentMode_ar,
    paymentMode_fr: opts.paymentMode_fr,
    subProgram_ar: formatSubProgramCell(opts.meta, 'ar'),
    subProgram_fr: formatSubProgramCell(opts.meta, 'fr'),
    reference_ar: `${TRESOR_BANK_AVIS_AR.referencePrefix}${payrollMonthYearAr(opts.month, opts.year)}`,
    reference_fr: `${TRESOR_BANK_AVIS_FR.referencePrefix}${payrollMonthYearFr(opts.month, opts.year)}`,
    pack,
    org,
  };

  const out: TresorBankAvisDocument[] = [];
  for (const group of opts.groups) {
    const slips = sortPaymentWorkers(
      group.slips.filter((s) => round2(s.net) > 0),
    );
    for (const s of slips) {
      const amount = round2(s.net);
      out.push({
        ...base,
        bankLabel_ar: group.bankLabel_ar,
        bankLabel_fr: group.bankLabel_fr,
        beneficiary: s.fullName.trim(),
        account: (s.account ?? '').trim(),
        amount,
        amountInWords_ar: amountInWords(amount, 'ar'),
        amountInWords_fr: amountInWords(amount, 'fr'),
      });
    }
  }
  return out;
}
