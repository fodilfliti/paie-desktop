/**
 * سند الإيرادات COS — détail œuvre sociale (r_cos.fr3).
 * Rows: employees with oeuvre_social > 0; split CCP / TRESOR / BANKS like legacy cos_global.
 */
import { amountInWords } from './amountWords';
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';
import { COS_AR, COS_FR } from './cosFr3';
import { paymentChannelOf, type PaymentChannel } from './paymentChannel';

export type CosChannel = PaymentChannel;

export interface CosSlipInput {
  matricule: string;
  fullName: string;
  oeuvreSocial: number;
  paymentMethodCode: string | null | undefined;
  isContractuel: boolean;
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

function accountFor(channel: CosChannel, base: string): string {
  if (channel === 'CCP') return `ccp ${base}`;
  if (channel === 'TRESOR') return `tresor ${base}`;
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
  },
): CosDocument | null {
  const withOs = slips.filter((s) => round2(s.oeuvreSocial) > 0);
  if (withOs.length === 0) return null;

  const rows: CosRow[] = withOs
    .map((s) => ({
      matricule: s.matricule,
      fullName: s.fullName,
      amount: round2(s.oeuvreSocial),
    }))
    .sort((a, b) => a.fullName.localeCompare(b.fullName, 'ar'));

  const total = round2(rows.reduce((s, r) => s + r.amount, 0));
  const mix = employeeMix(withOs);

  return {
    channel,
    year: opts.year,
    month: opts.month,
    periodLabel: ` ${opts.month} ${opts.year}`,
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
}): CosDocument[] {
  const org: OrgHeader = { ...DEFAULT_ORG_HEADER, ...opts.org };
  const printDate =
    opts.printDate ??
    new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  const ordonnateurCode = opts.ordonnateurCode ?? COS_AR.defaultOrdonnateurCode;
  const chapitre = opts.chapitre ?? COS_AR.defaultChapitre;
  const accountNo = opts.accountNo ?? COS_AR.defaultAccount;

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
    });
    if (doc) out.push(doc);
  }
  return out;
}
