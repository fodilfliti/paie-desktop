/**
 * سند الإيرادات COS — r_cos.fr3 detail list + cos_global (OS + 9/100).
 * Split CCP / TRESOR / BANKS like legacy cosClick / cos_global.
 */
import { amountInWords } from './amountWords';
import { payrollMonthYearAr } from './payrollMonthNames';
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';
import { COS_AR, COS_FR, COS_NINE_PCT_RATE } from './cosFr3';
import {
  DEFAULT_TRESOR_META,
  formatTresorActivityCell,
  formatTresorSubActivityCell,
  type TresorMeta,
} from '../config/tresorSettings';
import { paymentChannelOf, type PaymentChannel } from './paymentChannel';
import { sortPaymentWorkers } from './sortPaymentWorkers';

export type CosChannel = PaymentChannel;

export interface CosSlipInput {
  matricule: string;
  fullName: string;
  oeuvreSocial: number;
  /** Taxable base — used by COS global 9/100. */
  baseImposable?: number;
  paymentMethodCode: string | null | undefined;
  isContractuel: boolean;
  /** الرقم الاستدلالي — sort key */
  indexNo?: number | null;
  /** درجة (نقاط) — sort key */
  degree?: string | number | null;
  /** نقاط المنصب — sort key */
  postePoints?: number | null;
}

export interface CosRow {
  matricule: string;
  fullName: string;
  amount: number;
}

export interface CosDocument {
  channel: CosChannel;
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
  rows: CosRow[];
  total: number;
  amountInWords_ar: string;
  amountInWords_fr: string;
  headcount: number;
  legacyFr3: string;
  mandatNo?: string;
  mandatDate?: string;
  subject_ar?: string;
  subject_fr?: string;
  meta: TresorMeta;
}

/** Aggregated سند الإيرادات COS — headcount / OS / 9/100 (legacy cos_global). */
export interface CosGlobalDocument {
  channel: CosChannel;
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
  os: number;
  ninePct: number;
  total: number;
  amountInWords_ar: string;
  amountInWords_fr: string;
  legacyFr3: string;
  mandatNo?: string;
  mandatDate?: string;
  subject_ar?: string;
  subject_fr?: string;
  activity_ar: string;
  activity_fr: string;
  subActivity: string;
  meta: TresorMeta;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function channelOf(code: string | null | undefined): CosChannel {
  return paymentChannelOf(code);
}

function employeeMix(slips: CosSlipInput[]): { ar: string; fr: string } {
  const anyTit = slips.some((s) => !s.isContractuel);
  const anyCont = slips.some((s) => s.isContractuel);
  if (anyTit && anyCont) {
    return { ar: COS_AR.employeesMixed, fr: COS_FR.employeesMixed };
  }
  if (anyCont) {
    return { ar: COS_AR.employeesContractuel, fr: COS_FR.employeesContractuel };
  }
  return { ar: COS_AR.employeesTitulaire, fr: COS_FR.employeesTitulaire };
}

/** Account number only — no «ccp» / «tresor» prefix (comptable request). */
function accountFor(_channel: CosChannel, base: string): string {
  return base;
}

function buildOne(
  channel: CosChannel,
  slips: CosSlipInput[],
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
    meta: TresorMeta;
  },
): CosDocument | null {
  const withOs = slips.filter((s) => round2(s.oeuvreSocial) > 0);
  if (withOs.length === 0) return null;

  const rows: CosRow[] = sortPaymentWorkers(withOs).map((s) => ({
    matricule: s.matricule,
    fullName: s.fullName,
    amount: round2(s.oeuvreSocial),
  }));

  const total = round2(rows.reduce((s, r) => s + r.amount, 0));
  const mix = employeeMix(withOs);

  return {
    channel,
    year: opts.year,
    month: opts.month,
    periodLabel: ` ${payrollMonthYearAr(opts.month, opts.year)}`,
    printDate: opts.printDate,
    ordonnateurCode: opts.ordonnateurCode,
    chapitre: opts.chapitre,
    accountNo: accountFor(channel, opts.accountNo),
    employeesLabel_ar: mix.ar,
    employeesLabel_fr: mix.fr,
    org: opts.org,
    rows,
    total,
    amountInWords_ar: amountInWords(total, 'ar'),
    amountInWords_fr: amountInWords(total, 'fr'),
    headcount: rows.length,
    legacyFr3: 'r_cos.fr3',
    mandatNo: opts.mandatNo,
    mandatDate: opts.mandatDate,
    subject_ar: opts.subject_ar,
    subject_fr: opts.subject_fr,
    meta: opts.meta,
  };
}

/** Build COS detail pages per channel (skip empty / zero OS). */
export function buildCosDocuments(opts: {
  slips: CosSlipInput[];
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
  meta?: TresorMeta;
}): CosDocument[] {
  const org: OrgHeader = { ...DEFAULT_ORG_HEADER, ...opts.org };
  const printDate =
    opts.printDate ??
    new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  const ordonnateurCode = opts.ordonnateurCode ?? COS_AR.defaultOrdonnateurCode;
  const chapitre = opts.chapitre ?? COS_AR.defaultChapitre;
  const accountNo = opts.accountNo ?? COS_AR.defaultAccount;
  const tresor = opts.meta ?? DEFAULT_TRESOR_META;

  const by: Record<CosChannel, CosSlipInput[]> = {
    CCP: [],
    TRESOR: [],
    BANKS: [],
  };
  for (const s of opts.slips) {
    by[channelOf(s.paymentMethodCode)].push(s);
  }

  const out: CosDocument[] = [];
  for (const ch of ['CCP', 'TRESOR', 'BANKS'] as CosChannel[]) {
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
      meta: tresor,
    });
    if (doc) out.push(doc);
  }
  return out;
}

function buildOneGlobal(
  channel: CosChannel,
  slips: CosSlipInput[],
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
    activity_ar: string;
    activity_fr: string;
    subActivity: string;
    meta: TresorMeta;
  },
): CosGlobalDocument | null {
  const withOs = slips.filter((s) => round2(s.oeuvreSocial) > 0);
  if (withOs.length === 0) return null;
  // سند COS — body is œuvre sociale only (9% is the CNAS sanad; 25% is the employer sanad).
  const os = round2(withOs.reduce((a, s) => a + round2(s.oeuvreSocial), 0));
  const brut = round2(slips.reduce((a, s) => a + round2(s.baseImposable ?? 0), 0));
  const ninePct = round2(brut * COS_NINE_PCT_RATE);
  const total = os;
  const mix = employeeMix(slips);

  return {
    channel,
    year: opts.year,
    month: opts.month,
    periodLabel: ` ${payrollMonthYearAr(opts.month, opts.year)}`,
    printDate: opts.printDate,
    ordonnateurCode: opts.ordonnateurCode,
    chapitre: opts.chapitre,
    accountNo: accountFor(channel, opts.accountNo),
    employeesLabel_ar: mix.ar,
    employeesLabel_fr: mix.fr,
    org: opts.org,
    headcount: withOs.length,
    os,
    ninePct,
    total,
    amountInWords_ar: amountInWords(total, 'ar'),
    amountInWords_fr: amountInWords(total, 'fr'),
    legacyFr3: 'cos_global',
    mandatNo: opts.mandatNo,
    mandatDate: opts.mandatDate,
    subject_ar: opts.subject_ar,
    subject_fr: opts.subject_fr,
    activity_ar: opts.activity_ar,
    activity_fr: opts.activity_fr,
    subActivity: opts.subActivity,
    meta: opts.meta,
  };
}

/** COS global pages per channel — OS + 9/100, like CNAS global SS + 25%. */
export function buildCosGlobalDocuments(opts: {
  slips: CosSlipInput[];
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
  meta?: TresorMeta;
}): CosGlobalDocument[] {
  const org: OrgHeader = { ...DEFAULT_ORG_HEADER, ...opts.org };
  const printDate =
    opts.printDate ??
    new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  const ordonnateurCode = opts.ordonnateurCode ?? COS_AR.defaultOrdonnateurCode;
  const chapitre = opts.chapitre ?? COS_AR.defaultChapitre;
  const accountNo = opts.accountNo ?? COS_AR.defaultAccount;
  const tresor = opts.meta ?? DEFAULT_TRESOR_META;
  const activity_ar = formatTresorActivityCell(tresor, 'ar');
  const activity_fr = formatTresorActivityCell(tresor, 'fr');
  const subActivity = formatTresorSubActivityCell(tresor);

  const by: Record<CosChannel, CosSlipInput[]> = {
    CCP: [],
    TRESOR: [],
    BANKS: [],
  };
  for (const s of opts.slips) {
    by[channelOf(s.paymentMethodCode)].push(s);
  }

  const out: CosGlobalDocument[] = [];
  for (const ch of ['CCP', 'TRESOR', 'BANKS'] as CosChannel[]) {
    const doc = buildOneGlobal(ch, by[ch], {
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
      activity_ar,
      activity_fr,
      subActivity,
      meta: tresor,
    });
    if (doc) out.push(doc);
  }
  return out;
}
