/**
 * سند الإيرادات (r_cnas_global.fr3) — employee SS 9% by payment channel.
 * Body total = SS only; employer 25% is the separate سند 25%.
 */
import type { PayslipCalcResult } from './engine';
import { amountInWords } from './amountWords';
import { payrollMonthYearAr } from './payrollMonthNames';
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';
import { CNAS_AR, CNAS_FR, CNAS_SS_EMPLOYER_RATE } from './cnasFr3';
import {
  DEFAULT_TRESOR_META,
  formatTresorActivityCell,
  formatTresorSubActivityCell,
  type TresorMeta,
} from '../config/tresorSettings';
import { paymentChannelOf, type PaymentChannel } from './paymentChannel';
import { sortPaymentWorkers } from './sortPaymentWorkers';

export type CnasChannel = PaymentChannel;

export interface CnasSlipInput {
  calc: PayslipCalcResult;
  paymentMethodCode: string | null | undefined;
  isContractuel: boolean;
  fullName?: string;
  /** نقاط الاستدلال — used by detail pages / sort. */
  indexNo?: number | null;
  /** درجة (نقاط) — sort key */
  degree?: string | number | null;
  /** نقاط المنصب — sort key */
  postePoints?: number | null;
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
  activity_ar: string;
  activity_fr: string;
  subActivity: string;
  /** Admin Trésor codes for shared form header (LOLF). */
  meta: TresorMeta;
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
    activity_ar: string;
    activity_fr: string;
    subActivity: string;
    meta: TresorMeta;
  },
): CnasDocument | null {
  if (slips.length === 0) return null;
  const ss = round2(slips.reduce((s, x) => s + x.calc.ss, 0));
  const brut = round2(slips.reduce((s, x) => s + x.calc.baseImposable, 0));
  const patronal = round2(brut * CNAS_SS_EMPLOYER_RATE);
  // سند 9% — body is SS only; employer 25% is the separate سند 25%.
  const total = ss;
  const mix = employeeMix(slips);
  const periodLabel = ` ${payrollMonthYearAr(opts.month, opts.year)}`;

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
    activity_ar: opts.activity_ar,
    activity_fr: opts.activity_fr,
    subActivity: opts.subActivity,
    meta: opts.meta,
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
  meta?: TresorMeta;
}): CnasDocument[] {
  const org: OrgHeader = { ...DEFAULT_ORG_HEADER, ...opts.org };
  const printDate =
    opts.printDate ??
    new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  const ordonnateurCode = opts.ordonnateurCode ?? CNAS_AR.defaultOrdonnateurCode;
  const chapitre = opts.chapitre ?? CNAS_AR.defaultChapitre;
  const accountNo = opts.accountNo ?? CNAS_AR.defaultAccount;
  const tresor = opts.meta ?? DEFAULT_TRESOR_META;
  const activity_ar = formatTresorActivityCell(tresor, 'ar');
  const activity_fr = formatTresorActivityCell(tresor, 'fr');
  const subActivity = formatTresorSubActivityCell(tresor);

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
      activity_ar,
      activity_fr,
      subActivity,
      meta: tresor,
    });
    if (doc) out.push(doc);
  }
  return out;
}

/** Leave ~5 rows empty at page bottom for ordonnateur signature (same idea as R1 = 15). */
export const CNAS_DETAIL_ROWS_PER_PAGE = 15;

export interface CnasDetailRow {
  fullName: string;
  indexNo: string;
  amount: number;
}

export interface CnasDetailDocument {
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
  rows: CnasDetailRow[];
  total: number;
  amountInWords_ar: string;
  amountInWords_fr: string;
  headcount: number;
  pageNo: number;
  pageCount: number;
  showAmountWords: boolean;
  mandatNo?: string;
  mandatDate?: string;
  subject_ar?: string;
  subject_fr?: string;
  meta: TresorMeta;
}

function chunkRows<T>(items: T[], size: number): T[][] {
  if (items.length === 0) return [];
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

function formatIndexNo(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '';
  return String(n);
}

/** Worker-level سند الإيرادات — name / نقاط الاستدلال / SS amount, 15 per page. */
export function buildCnasDetailDocuments(opts: {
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
  meta?: TresorMeta;
}): CnasDetailDocument[] {
  const org: OrgHeader = { ...DEFAULT_ORG_HEADER, ...opts.org };
  const printDate =
    opts.printDate ??
    new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  const ordonnateurCode = opts.ordonnateurCode ?? CNAS_AR.defaultOrdonnateurCode;
  const chapitre = opts.chapitre ?? CNAS_AR.defaultChapitre;
  const accountNo = opts.accountNo ?? CNAS_AR.defaultAccount;
  const tresor = opts.meta ?? DEFAULT_TRESOR_META;

  const by: Record<CnasChannel, CnasSlipInput[]> = {
    CCP: [],
    TRESOR: [],
    BANKS: [],
  };
  for (const s of opts.slips) {
    if (round2(s.calc.ss) <= 0) continue;
    by[channelOf(s.paymentMethodCode)].push(s);
  }

  const out: CnasDetailDocument[] = [];
  for (const ch of ['CCP', 'TRESOR', 'BANKS'] as CnasChannel[]) {
    const slips = by[ch];
    if (slips.length === 0) continue;
    const allRows: CnasDetailRow[] = sortPaymentWorkers(slips).map((s) => ({
      fullName: (s.fullName ?? '').trim(),
      indexNo: formatIndexNo(s.indexNo),
      amount: round2(s.calc.ss),
    }));
    const grandTotal = round2(allRows.reduce((a, r) => a + r.amount, 0));
    const mix = employeeMix(slips);
    const chunks = chunkRows(allRows, CNAS_DETAIL_ROWS_PER_PAGE);
    const pageCount = chunks.length;
    chunks.forEach((rows, i) => {
      const isLast = i === pageCount - 1;
      const pageTotal = round2(rows.reduce((a, r) => a + r.amount, 0));
      out.push({
        channel: ch,
        year: opts.year,
        month: opts.month,
        periodLabel: ` ${payrollMonthYearAr(opts.month, opts.year)}`,
        printDate,
        ordonnateurCode,
        chapitre,
        accountNo,
        employeesLabel_ar: mix.ar,
        employeesLabel_fr: mix.fr,
        org,
        rows,
        total: isLast ? grandTotal : pageTotal,
        amountInWords_ar: amountInWords(grandTotal, 'ar'),
        amountInWords_fr: amountInWords(grandTotal, 'fr'),
        headcount: allRows.length,
        pageNo: i + 1,
        pageCount,
        showAmountWords: isLast,
        mandatNo: opts.mandatNo,
        mandatDate: opts.mandatDate,
        subject_ar: opts.subject_ar,
        subject_fr: opts.subject_fr,
        meta: tresor,
      });
    });
  }
  return out;
}
