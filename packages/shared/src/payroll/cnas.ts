/**
 * سند الإيرادات (r_cnas_global.fr3) — SS + patronal by payment channel.
 */
import type { PayslipCalcResult } from './engine';
import { amountInWords } from './amountWords';
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';
import { CNAS_AR, CNAS_FR, CNAS_SS_EMPLOYER_RATE } from './cnasFr3';
import { paymentChannelOf, type PaymentChannel } from './paymentChannel';

export type CnasChannel = PaymentChannel;

export interface CnasSlipInput {
  calc: PayslipCalcResult;
  paymentMethodCode: string | null | undefined;
  isContractuel: boolean;
}

export interface CnasDocument {
  channel: CnasChannel;
  year: number;
  month: number;
  periodLabel: string;
  printDate: string;
  ordonnateurCode: string;
  chapitre: string;
  accountNo: string;
  employeesLabel_ar: string;
  employeesLabel_fr: string;
  org: OrgHeader;
  headcount: number;
  ss: number;
  patronal: number;
  total: number;
  amountInWords_ar: string;
  amountInWords_fr: string;
  legacyFr3: string;
  /** Trésor pack R3 */
  mandatNo?: string;
  mandatDate?: string;
  subject_ar?: string;
  subject_fr?: string;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function channelOf(code: string | null | undefined): CnasChannel {
  return paymentChannelOf(code);
}

function employeeMix(slips: CnasSlipInput[]): { ar: string; fr: string } {
  const anyTit = slips.some((s) => !s.isContractuel);
  const anyCont = slips.some((s) => s.isContractuel);
  if (anyTit && anyCont) {
    return { ar: CNAS_AR.employeesMixed, fr: CNAS_FR.employeesMixed };
  }
  if (anyCont) {
    return { ar: CNAS_AR.employeesContractuel, fr: CNAS_FR.employeesContractuel };
  }
  return { ar: CNAS_AR.employeesTitulaire, fr: CNAS_FR.employeesTitulaire };
}

function buildOne(
  channel: CnasChannel,
  slips: CnasSlipInput[],
  opts: {
    year: number;
    month: number;
    org: OrgHeader;
    printDate: string;
    ordonnateurCode: string;
    chapitre: string;
    accountNo: string;
    mandatNo?: string;
    mandatDate?: string;
    subject_ar?: string;
    subject_fr?: string;
  },
): CnasDocument | null {
  if (slips.length === 0) return null;
  const ss = round2(slips.reduce((s, x) => s + x.calc.ss, 0));
  const brut = round2(slips.reduce((s, x) => s + x.calc.baseImposable, 0));
  const patronal = round2(brut * CNAS_SS_EMPLOYER_RATE);
  const total = round2(ss + patronal);
  const mix = employeeMix(slips);
  const periodLabel = ` ${opts.month} ${opts.year}`;

  return {
    channel,
    year: opts.year,
    month: opts.month,
    periodLabel,
    printDate: opts.printDate,
    ordonnateurCode: opts.ordonnateurCode,
    chapitre: opts.chapitre,
    accountNo: opts.accountNo,
    employeesLabel_ar: mix.ar,
    employeesLabel_fr: mix.fr,
    org: opts.org,
    headcount: slips.length,
    ss,
    patronal,
    total,
    amountInWords_ar: amountInWords(total, 'ar'),
    amountInWords_fr: amountInWords(total, 'fr'),
    legacyFr3: 'r_cnas_global.fr3',
    mandatNo: opts.mandatNo,
    mandatDate: opts.mandatDate,
    subject_ar: opts.subject_ar,
    subject_fr: opts.subject_fr,
  };
}

/** Build CCP / TRESOR / BANKS CNAS pages (skip empty), like legacy cnas_tit. */
export function buildCnasDocuments(opts: {
  slips: CnasSlipInput[];
  year: number;
  month: number;
  org?: Partial<OrgHeader>;
  printDate?: string;
  ordonnateurCode?: string;
  chapitre?: string;
  accountNo?: string;
  mandatNo?: string;
  mandatDate?: string;
  subject_ar?: string;
  subject_fr?: string;
}): CnasDocument[] {
  const org: OrgHeader = { ...DEFAULT_ORG_HEADER, ...opts.org };
  const printDate =
    opts.printDate ??
    new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  const ordonnateurCode = opts.ordonnateurCode ?? CNAS_AR.defaultOrdonnateurCode;
  const chapitre = opts.chapitre ?? CNAS_AR.defaultChapitre;
  const accountNo = opts.accountNo ?? CNAS_AR.defaultAccount;

  const by: Record<CnasChannel, CnasSlipInput[]> = {
    CCP: [],
    TRESOR: [],
    BANKS: [],
  };
  for (const s of opts.slips) {
    by[channelOf(s.paymentMethodCode)].push(s);
  }

  const out: CnasDocument[] = [];
  for (const ch of ['CCP', 'TRESOR', 'BANKS'] as CnasChannel[]) {
    const doc = buildOne(ch, by[ch], {
      year: opts.year,
      month: opts.month,
      org,
      printDate,
      ordonnateurCode,
      chapitre,
      accountNo,
      mandatNo: opts.mandatNo,
      mandatDate: opts.mandatDate,
      subject_ar: opts.subject_ar,
      subject_fr: opts.subject_fr,
    });
    if (doc) out.push(doc);
  }
  return out;
}
