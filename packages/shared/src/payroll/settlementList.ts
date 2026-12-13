/**
 * Settlement Décomptes list print (Paie_old Etat NV / QReport01nv_decomptes).
 * NOT تفصيل الحساب (`decompte.ts`).
 */
import { amountInWords } from './amountWords';
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';
import { paymentChannelOf, type PaymentChannel } from './paymentChannel';
import { MANDAT_AR } from './mandatFr3';
import { sortPaymentWorkers } from './sortPaymentWorkers';

export type SettlementListChannel = PaymentChannel;

export interface SettlementListSlipInput {
  matricule: string;
  fullName: string;
  account?: string | null;
  base: number;
  montant: number;
  irg: number;
  ss: number;
  ifr: number;
  net: number;
  paymentMethodCode: string | null | undefined;
  isContractuel: boolean;
  indexNo?: number | null;
  degree?: string | number | null;
}

export interface SettlementListRow {
  lineNo: number;
  matricule: string;
  fullName: string;
  account: string;
  base: number;
  montant: number;
  irg: number;
  ss: number;
  ifr: number;
  net: number;
}

export interface SettlementListTotals {
  base: number;
  montant: number;
  irg: number;
  ss: number;
  ifr: number;
  net: number;
}

export interface SettlementListDocument {
  channel: SettlementListChannel;
  year: number;
  month: number;
  printDate: string;
  ordonnateurCode: string;
  employeesLabel_ar: string;
  employeesLabel_fr: string;
  paymentMode_ar: string;
  paymentMode_fr: string;
  org: OrgHeader;
  rows: SettlementListRow[];
  totals: SettlementListTotals;
  amountInWords_ar: string;
  amountInWords_fr: string;
  headcount: number;
  /** Legacy QuickReport unit name (DFM not shipped). */
  legacyFr3: string;
}

export const SETTLEMENT_LIST_AR = {
  title: 'قائمة التسوية',
  subtitle: 'حالة الدفع — تسويات',
  matricule: 'الرقم',
  name: 'الاسم واللقب',
  account: 'رقم الحساب',
  base: 'الأساس',
  montant: 'المبلغ',
  irg: 'IRG',
  ss: 'SS',
  ifr: 'IFR',
  net: 'الصافي',
  total: 'المجموع',
  employeesTitulaire: 'مرسمون',
  employeesContractuel: 'متعاقدون',
  employeesMixed: 'مستخدمون',
  modeCcp: 'ح ب ج',
  modeTresor: 'خزينة',
  modeBanks: 'مجموع البنوك',
  period: 'فترة التسوية',
} as const;

export const SETTLEMENT_LIST_FR = {
  title: 'Liste des décomptes',
  subtitle: 'État de paiement — décomptes',
  matricule: 'Matricule',
  name: 'Nom et prénom',
  account: 'N° compte',
  base: 'Base',
  montant: 'Montant',
  irg: 'IRG',
  ss: 'SS',
  ifr: 'IFR',
  net: 'Net',
  total: 'Total',
  employeesTitulaire: 'Titulaires',
  employeesContractuel: 'Contractuels',
  employeesMixed: 'Agents',
  modeCcp: 'CCP',
  modeTresor: 'Trésor',
  modeBanks: 'Banques',
  period: 'Période décompte',
} as const;

export type SettlementListLabels = typeof SETTLEMENT_LIST_AR | typeof SETTLEMENT_LIST_FR;

export function settlementListLabels(locale: 'ar' | 'fr'): SettlementListLabels {
  return locale === 'fr' ? SETTLEMENT_LIST_FR : SETTLEMENT_LIST_AR;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function employeeMix(slips: SettlementListSlipInput[]): { ar: string; fr: string } {
  const anyTit = slips.some((s) => !s.isContractuel);
  const anyCont = slips.some((s) => s.isContractuel);
  if (anyTit && anyCont) {
    return { ar: SETTLEMENT_LIST_AR.employeesMixed, fr: SETTLEMENT_LIST_FR.employeesMixed };
  }
  if (anyCont) {
    return {
      ar: SETTLEMENT_LIST_AR.employeesContractuel,
      fr: SETTLEMENT_LIST_FR.employeesContractuel,
    };
  }
  return {
    ar: SETTLEMENT_LIST_AR.employeesTitulaire,
    fr: SETTLEMENT_LIST_FR.employeesTitulaire,
  };
}

function paymentModeFor(channel: SettlementListChannel): { ar: string; fr: string } {
  if (channel === 'CCP') {
    return { ar: SETTLEMENT_LIST_AR.modeCcp, fr: SETTLEMENT_LIST_FR.modeCcp };
  }
  if (channel === 'TRESOR') {
    return { ar: SETTLEMENT_LIST_AR.modeTresor, fr: SETTLEMENT_LIST_FR.modeTresor };
  }
  return { ar: SETTLEMENT_LIST_AR.modeBanks, fr: SETTLEMENT_LIST_FR.modeBanks };
}

function buildOne(
  channel: SettlementListChannel,
  slips: SettlementListSlipInput[],
  opts: {
    year: number;
    month: number;
    org: OrgHeader;
    printDate: string;
    ordonnateurCode: string;
  },
): SettlementListDocument | null {
  const withNet = slips.filter((s) => round2(s.net) > 0);
  if (withNet.length === 0) return null;

  const sorted = sortPaymentWorkers(withNet);
  const rows: SettlementListRow[] = sorted.map((s, i) => ({
    lineNo: i + 1,
    matricule: s.matricule,
    fullName: s.fullName,
    account: (s.account ?? '').trim(),
    base: round2(s.base),
    montant: round2(s.montant),
    irg: round2(s.irg),
    ss: round2(s.ss),
    ifr: round2(s.ifr),
    net: round2(s.net),
  }));

  const totals: SettlementListTotals = {
    base: round2(rows.reduce((a, r) => a + r.base, 0)),
    montant: round2(rows.reduce((a, r) => a + r.montant, 0)),
    irg: round2(rows.reduce((a, r) => a + r.irg, 0)),
    ss: round2(rows.reduce((a, r) => a + r.ss, 0)),
    ifr: round2(rows.reduce((a, r) => a + r.ifr, 0)),
    net: round2(rows.reduce((a, r) => a + r.net, 0)),
  };
  const mix = employeeMix(withNet);
  const mode = paymentModeFor(channel);

  return {
    channel,
    year: opts.year,
    month: opts.month,
    printDate: opts.printDate,
    ordonnateurCode: opts.ordonnateurCode,
    employeesLabel_ar: mix.ar,
    employeesLabel_fr: mix.fr,
    paymentMode_ar: mode.ar,
    paymentMode_fr: mode.fr,
    org: opts.org,
    rows,
    totals,
    amountInWords_ar: amountInWords(totals.net, 'ar'),
    amountInWords_fr: amountInWords(totals.net, 'fr'),
    headcount: rows.length,
    legacyFr3: 'QReport01nv_decomptes',
  };
}

/**
 * Build CCP / TRESOR / BANKS list pages from stored settlement lines (skip empty).
 */
export function buildSettlementListDocuments(opts: {
  slips: SettlementListSlipInput[];
  year: number;
  month: number;
  org?: Partial<OrgHeader>;
  printDate?: string;
  ordonnateurCode?: string;
}): SettlementListDocument[] {
  const org: OrgHeader = { ...DEFAULT_ORG_HEADER, ...opts.org };
  const printDate =
    opts.printDate ??
    new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  const ordonnateurCode = opts.ordonnateurCode ?? MANDAT_AR.defaultOrdonnateurCode;

  const by: Record<SettlementListChannel, SettlementListSlipInput[]> = {
    CCP: [],
    TRESOR: [],
    BANKS: [],
  };
  for (const s of opts.slips) {
    by[paymentChannelOf(s.paymentMethodCode)].push(s);
  }

  const out: SettlementListDocument[] = [];
  for (const ch of ['CCP', 'TRESOR', 'BANKS'] as SettlementListChannel[]) {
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
