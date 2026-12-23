/**
 * حوالة التسديد (mandat_paie) — aggregate by bank from engine calcs.
 * Source of truth layout: u_dm.dfm mandat_paie (more complete than .fr3 file).
 */
import type { PayslipCalcResult } from './engine';
import { amountInWords } from './amountWords';
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';
import {
  MANDAT_AR,
  MANDAT_FR,
  MANDAT_SS_EMPLOYER_RATE,
} from './mandatFr3';
import {
  paymentChannelOf,
  type PaymentChannel,
} from './paymentChannel';

export type MandatChannel = PaymentChannel;

export interface MandatSlipInput {
  calc: PayslipCalcResult;
  paymentMethodCode: string | null | undefined;
  bankLabel_ar?: string | null;
  bankLabel_fr?: string | null;
  bankSortOrder?: number | null;
  /** true = متعاقدون; false = مرسمين */
  isContractuel: boolean;
}

/** Direct amounts (rendement lines) — same channel aggregation as mandat_paie. */
export interface MandatAmountSlipInput {
  net: number;
  ss: number;
  brut: number;
  irg: number;
  mutuelle?: number;
  oeuvreSocial?: number;
  autres?: number;
  paymentMethodCode: string | null | undefined;
  bankLabel_ar?: string | null;
  bankLabel_fr?: string | null;
  bankSortOrder?: number | null;
  isContractuel: boolean;
}

export interface MandatBankRow {
  bankLabel_ar: string;
  bankLabel_fr: string;
  sortOrder?: number;
  net: number;
  ss: number;
  brut: number;
  irg: number;
  mutuelle: number;
  oeuvreSocial: number;
  autres: number;
  headcount: number;
}

export interface MandatDocument {
  channel: MandatChannel;
  /** 'paie' = mandat_paie; 'pri' = mandat_pri; 'dec' = settlement décomptes. */
  variant: 'paie' | 'pri' | 'dec';
  year: number;
  month: number;
  /** Set for PRI (1–4). */
  quarter?: number;
  printDate: string;
  ordonnateurCode: string;
  employeesLabel_ar: string;
  employeesLabel_fr: string;
  paymentMode_ar: string;
  paymentMode_fr: string;
  org: OrgHeader;
  rows: MandatBankRow[];
  totalNet: number;
  totalSs: number;
  totalSsEmployer: number;
  totalIrg: number;
  totalMutuelle: number;
  totalOeuvreSocial: number;
  totalAutres: number;
  totalDeductions: number;
  /** Legacy somme = ss + ssEmployer + irg + net */
  mandatTotal: number;
  amountInWords_ar: string;
  amountInWords_fr: string;
  headcount: number;
  legacyFr3: string;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function channelOf(code: string | null | undefined): MandatChannel {
  return paymentChannelOf(code);
}

function bankKey(s: {
  paymentMethodCode: string | null | undefined;
  bankLabel_ar?: string | null;
  bankLabel_fr?: string | null;
}): string {
  const code = (s.paymentMethodCode ?? 'UNKNOWN').toUpperCase();
  const ar = (s.bankLabel_ar ?? '').trim();
  const fr = (s.bankLabel_fr ?? '').trim();
  return `${code}|${ar || fr || code}`;
}

function employeeMix(
  slips: { isContractuel: boolean }[],
): {
  ar: string;
  fr: string;
} {
  const anyTit = slips.some((s) => !s.isContractuel);
  const anyCont = slips.some((s) => s.isContractuel);
  if (anyTit && anyCont) {
    return { ar: MANDAT_AR.employeesMixed, fr: MANDAT_FR.employeesMixed };
  }
  if (anyCont) {
    return { ar: MANDAT_AR.employeesContractuel, fr: MANDAT_FR.employeesContractuel };
  }
  return { ar: MANDAT_AR.employeesTitulaire, fr: MANDAT_FR.employeesTitulaire };
}

function paymentModeFor(channel: MandatChannel): { ar: string; fr: string } {
  if (channel === 'CCP') {
    return { ar: 'ح ب ج', fr: 'CCP' };
  }
  if (channel === 'TRESOR') {
    return { ar: 'خزينة', fr: 'Trésor' };
  }
  return { ar: MANDAT_AR.modeAllBanks, fr: MANDAT_FR.modeAllBanks };
}

function aggregateAmountRows(slips: MandatAmountSlipInput[]): MandatBankRow[] {
  const orderOf = (v: number | null | undefined) => (v != null && v > 0 ? v : 999999);
  const map = new Map<string, MandatBankRow>();
  for (const s of slips) {
    const key = bankKey(s);
    const code = (s.paymentMethodCode ?? '').toUpperCase() || '—';
    const ord = orderOf(s.bankSortOrder);
    let row = map.get(key);
    if (!row) {
      row = {
        bankLabel_ar: (s.bankLabel_ar ?? '').trim() || code,
        bankLabel_fr: (s.bankLabel_fr ?? '').trim() || code,
        sortOrder: ord,
        net: 0,
        ss: 0,
        brut: 0,
        irg: 0,
        mutuelle: 0,
        oeuvreSocial: 0,
        autres: 0,
        headcount: 0,
      };
      map.set(key, row);
    } else if (ord < (row.sortOrder ?? 999999)) {
      row.sortOrder = ord;
    }
    row.net = round2(row.net + s.net);
    row.ss = round2(row.ss + s.ss);
    row.brut = round2(row.brut + s.brut);
    row.irg = round2(row.irg + s.irg);
    row.mutuelle = round2(row.mutuelle + (s.mutuelle ?? 0));
    row.oeuvreSocial = round2(row.oeuvreSocial + (s.oeuvreSocial ?? 0));
    row.autres = round2(row.autres + (s.autres ?? 0));
    row.headcount += 1;
  }
  return [...map.values()].sort((a, b) => {
    const ao = a.sortOrder ?? 999999;
    const bo = b.sortOrder ?? 999999;
    if (ao !== bo) return ao - bo;
    return a.bankLabel_ar.localeCompare(b.bankLabel_ar, 'ar');
  });
}

function buildOneFromAmounts(
  channel: MandatChannel,
  slips: MandatAmountSlipInput[],
  opts: {
    year: number;
    month: number;
    quarter?: number;
    variant: 'paie' | 'pri' | 'dec';
    org: OrgHeader;
    printDate: string;
    ordonnateurCode: string;
  },
): MandatDocument | null {
  if (slips.length === 0) return null;
  const rows = aggregateAmountRows(slips);
  const totalNet = round2(rows.reduce((s, r) => s + r.net, 0));
  const totalSs = round2(rows.reduce((s, r) => s + r.ss, 0));
  const totalBrut = round2(rows.reduce((s, r) => s + r.brut, 0));
  const totalSsEmployer = round2(totalBrut * MANDAT_SS_EMPLOYER_RATE);
  const totalIrg = round2(rows.reduce((s, r) => s + r.irg, 0));
  const totalMutuelle = round2(rows.reduce((s, r) => s + r.mutuelle, 0));
  const totalOeuvreSocial = round2(rows.reduce((s, r) => s + r.oeuvreSocial, 0));
  const totalAutres = round2(rows.reduce((s, r) => s + r.autres, 0));
  const totalDeductions = round2(
    totalSs +
      totalSsEmployer +
      totalIrg +
      totalMutuelle +
      totalOeuvreSocial +
      totalAutres,
  );
  const mandatTotal = round2(totalSs + totalSsEmployer + totalIrg + totalNet);
  const mix = employeeMix(slips);
  const mode = paymentModeFor(channel);

  const legacyFr3 =
    opts.variant === 'pri'
      ? 'mandat_pri.fr3'
      : opts.variant === 'dec'
        ? 'QReport0411_Decomptes'
        : 'mandat_paie.fr3';

  const singleBankAr = rows.length === 1 ? rows[0]!.bankLabel_ar.trim() : '';
  const singleBankFr = rows.length === 1 ? rows[0]!.bankLabel_fr.trim() : '';
  const paymentMode_ar =
    singleBankAr && !mode.ar.includes(singleBankAr) ? `${mode.ar} - ${singleBankAr}` : mode.ar;
  const paymentMode_fr =
    singleBankFr && !mode.fr.includes(singleBankFr) ? `${mode.fr} - ${singleBankFr}` : mode.fr;

  return {
    channel,
    variant: opts.variant,
    year: opts.year,
    month: opts.month,
    quarter: opts.quarter,
    printDate: opts.printDate,
    ordonnateurCode: opts.ordonnateurCode,
    employeesLabel_ar: mix.ar,
    employeesLabel_fr: mix.fr,
    paymentMode_ar,
    paymentMode_fr,
    org: opts.org,
    rows,
    totalNet,
    totalSs,
    totalSsEmployer,
    totalIrg,
    totalMutuelle,
    totalOeuvreSocial,
    totalAutres,
    totalDeductions,
    mandatTotal,
    amountInWords_ar: amountInWords(mandatTotal, 'ar'),
    amountInWords_fr: amountInWords(mandatTotal, 'fr'),
    headcount: slips.length,
    legacyFr3,
  };
}

function buildOne(
  channel: MandatChannel,
  slips: MandatSlipInput[],
  opts: {
    year: number;
    month: number;
    org: OrgHeader;
    printDate: string;
    ordonnateurCode: string;
  },
): MandatDocument | null {
  return buildOneFromAmounts(
    channel,
    slips.map((s) => ({
      net: s.calc.net,
      ss: s.calc.ss,
      brut: s.calc.baseImposable + s.calc.af + s.calc.salaireUnique + (s.calc.majoration ?? 0),
      irg: s.calc.irg,
      mutuelle: s.calc.mutuelle,
      oeuvreSocial: s.calc.oeuvreSocial,
      autres: s.calc.autresPrelevements + s.calc.absenceDeduction,
      paymentMethodCode: s.paymentMethodCode,
      bankLabel_ar: s.bankLabel_ar,
      bankLabel_fr: s.bankLabel_fr,
      bankSortOrder: s.bankSortOrder,
      isContractuel: s.isContractuel,
    })),
    { ...opts, variant: 'paie' },
  );
}

/**
 * Build CCP / TRESOR / BANKS mandat pages (skip empty channels), like legacy.
 */
export function buildMandatDocuments(opts: {
  slips: MandatSlipInput[];
  year: number;
  month: number;
  org?: Partial<OrgHeader>;
  printDate?: string;
  ordonnateurCode?: string;
}): MandatDocument[] {
  const org: OrgHeader = { ...DEFAULT_ORG_HEADER, ...opts.org };
  const printDate =
    opts.printDate ??
    new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  const ordonnateurCode = opts.ordonnateurCode ?? MANDAT_AR.defaultOrdonnateurCode;

  const by: Record<MandatChannel, MandatSlipInput[]> = {
    CCP: [],
    TRESOR: [],
    BANKS: [],
  };
  for (const s of opts.slips) {
    by[channelOf(s.paymentMethodCode)].push(s);
  }

  const out: MandatDocument[] = [];
  for (const ch of ['CCP', 'TRESOR', 'BANKS'] as MandatChannel[]) {
    const doc = buildOne(ch, by[ch], {
      year: opts.year,
      month: opts.month,
      org,
      printDate,
      ordonnateurCode,
    });
    if (doc) out.push(doc);
  }
  return out;
}

/**
 * حوالة مردودية (mandat_pri) — same layout + trimestre; amounts from rendement lines.
 */
export function buildMandatPriDocuments(opts: {
  slips: MandatAmountSlipInput[];
  year: number;
  quarter: number;
  org?: Partial<OrgHeader>;
  printDate?: string;
  ordonnateurCode?: string;
}): MandatDocument[] {
  const org: OrgHeader = { ...DEFAULT_ORG_HEADER, ...opts.org };
  const printDate =
    opts.printDate ??
    new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  const ordonnateurCode = opts.ordonnateurCode ?? MANDAT_AR.defaultOrdonnateurCode;
  const withNet = opts.slips.filter((s) => round2(s.net) > 0);

  const by: Record<MandatChannel, MandatAmountSlipInput[]> = {
    CCP: [],
    TRESOR: [],
    BANKS: [],
  };
  for (const s of withNet) {
    by[channelOf(s.paymentMethodCode)].push(s);
  }

  const out: MandatDocument[] = [];
  for (const ch of ['CCP', 'TRESOR', 'BANKS'] as MandatChannel[]) {
    const doc = buildOneFromAmounts(ch, by[ch], {
      year: opts.year,
      month: opts.quarter,
      quarter: opts.quarter,
      variant: 'pri',
      org,
      printDate,
      ordonnateurCode,
    });
    if (doc) out.push(doc);
  }
  return out;
}

/**
 * حوالة التسوية (Décomptes) — same layout as mandat_paie; amounts from settlement lines.
 * brut ≈ montant (legacy base for employer SS share on footer).
 */
export function buildMandatDecDocuments(opts: {
  slips: MandatAmountSlipInput[];
  year: number;
  month: number;
  org?: Partial<OrgHeader>;
  printDate?: string;
  ordonnateurCode?: string;
}): MandatDocument[] {
  const org: OrgHeader = { ...DEFAULT_ORG_HEADER, ...opts.org };
  const printDate =
    opts.printDate ??
    new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  const ordonnateurCode = opts.ordonnateurCode ?? MANDAT_AR.defaultOrdonnateurCode;
  const withNet = opts.slips.filter((s) => round2(s.net) > 0);

  const by: Record<MandatChannel, MandatAmountSlipInput[]> = {
    CCP: [],
    TRESOR: [],
    BANKS: [],
  };
  for (const s of withNet) {
    by[channelOf(s.paymentMethodCode)].push(s);
  }

  const out: MandatDocument[] = [];
  for (const ch of ['CCP', 'TRESOR', 'BANKS'] as MandatChannel[]) {
    const doc = buildOneFromAmounts(ch, by[ch], {
      year: opts.year,
      month: opts.month,
      variant: 'dec',
      org,
      printDate,
      ordonnateurCode,
    });
    if (doc) out.push(doc);
  }
  return out;
}
