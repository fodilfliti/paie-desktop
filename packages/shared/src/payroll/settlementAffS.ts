/**
 * Settlement Aff.S virement list (Paie_old qreport083NVVV).
 * Slim net list by payment channel — not the full Etat NV table.
 */
import { amountInWords } from './amountWords';
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';
import { paymentChannelOf, type PaymentChannel } from './paymentChannel';
import { MANDAT_AR } from './mandatFr3';
import { sortPaymentWorkers } from './sortPaymentWorkers';

export type SettlementAffSChannel = PaymentChannel;

export interface SettlementAffSSlipInput {
  matricule: string;
  fullName: string;
  account?: string | null;
  net: number;
  paymentMethodCode: string | null | undefined;
  isContractuel: boolean;
  indexNo?: number | null;
  degree?: string | number | null;
}

export interface SettlementAffSRow {
  lineNo: number;
  matricule: string;
  fullName: string;
  account: string;
  net: number;
}

export interface SettlementAffSDocument {
  channel: SettlementAffSChannel;
  year: number;
  month: number;
  printDate: string;
  ordonnateurCode: string;
  employeesLabel_ar: string;
  employeesLabel_fr: string;
  paymentMode_ar: string;
  paymentMode_fr: string;
  org: OrgHeader;
  rows: SettlementAffSRow[];
  totalNet: number;
  amountInWords_ar: string;
  amountInWords_fr: string;
  headcount: number;
  legacyFr3: string;
}

export const SETTLEMENT_AFFS_AR = {
  title: 'إشعار تحويل Aff.S — تسوية',
  subtitle: 'Virement Aff.S',
  matricule: 'الرقم',
  name: 'الاسم واللقب',
  account: 'رقم الحساب',
  net: 'الصافي',
  total: 'المجموع',
  period: 'فترة التسوية',
  employeesTitulaire: 'مرسمون',
  employeesContractuel: 'متعاقدون',
  employeesMixed: 'مستخدمون',
  modeCcp: 'ح ب ج',
  modeTresor: 'خزينة',
  modeBanks: 'مجموع البنوك',
} as const;

export const SETTLEMENT_AFFS_FR = {
  title: 'Avis virement Aff.S — décomptes',
  subtitle: 'Virement Aff.S',
  matricule: 'Matricule',
  name: 'Nom et prénom',
  account: 'N° compte',
  net: 'Net',
  total: 'Total',
  period: 'Période décompte',
  employeesTitulaire: 'Titulaires',
  employeesContractuel: 'Contractuels',
  employeesMixed: 'Agents',
  modeCcp: 'CCP',
  modeTresor: 'Trésor',
  modeBanks: 'Banques',
} as const;

export type SettlementAffSLabels = typeof SETTLEMENT_AFFS_AR | typeof SETTLEMENT_AFFS_FR;

export function settlementAffSLabels(locale: 'ar' | 'fr'): SettlementAffSLabels {
  return locale === 'fr' ? SETTLEMENT_AFFS_FR : SETTLEMENT_AFFS_AR;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function employeeMix(slips: SettlementAffSSlipInput[]): { ar: string; fr: string } {
  const anyTit = slips.some((s) => !s.isContractuel);
  const anyCont = slips.some((s) => s.isContractuel);
  if (anyTit && anyCont) {
    return { ar: SETTLEMENT_AFFS_AR.employeesMixed, fr: SETTLEMENT_AFFS_FR.employeesMixed };
  }
  if (anyCont) {
    return {
      ar: SETTLEMENT_AFFS_AR.employeesContractuel,
      fr: SETTLEMENT_AFFS_FR.employeesContractuel,
    };
  }
  return {
    ar: SETTLEMENT_AFFS_AR.employeesTitulaire,
    fr: SETTLEMENT_AFFS_FR.employeesTitulaire,
  };
}

function paymentModeFor(channel: SettlementAffSChannel): { ar: string; fr: string } {
  if (channel === 'CCP') {
    return { ar: SETTLEMENT_AFFS_AR.modeCcp, fr: SETTLEMENT_AFFS_FR.modeCcp };
  }
  if (channel === 'TRESOR') {
    return { ar: SETTLEMENT_AFFS_AR.modeTresor, fr: SETTLEMENT_AFFS_FR.modeTresor };
  }
  return { ar: SETTLEMENT_AFFS_AR.modeBanks, fr: SETTLEMENT_AFFS_FR.modeBanks };
}

function buildOne(
  channel: SettlementAffSChannel,
  slips: SettlementAffSSlipInput[],
  opts: {
    year: number;
    month: number;
    org: OrgHeader;
    printDate: string;
    ordonnateurCode: string;
  },
): SettlementAffSDocument | null {
  const withNet = slips.filter((s) => round2(s.net) > 0);
  if (withNet.length === 0) return null;

  const sorted = sortPaymentWorkers(withNet);
  const rows: SettlementAffSRow[] = sorted.map((s, i) => ({
    lineNo: i + 1,
    matricule: s.matricule,
    fullName: s.fullName,
    account: (s.account ?? '').trim(),
    net: round2(s.net),
  }));
  const totalNet = round2(rows.reduce((a, r) => a + r.net, 0));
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
    totalNet,
    amountInWords_ar: amountInWords(totalNet, 'ar'),
    amountInWords_fr: amountInWords(totalNet, 'fr'),
    headcount: rows.length,
    legacyFr3: 'qreport083NVVV',
  };
}

export function buildSettlementAffSDocuments(opts: {
  slips: SettlementAffSSlipInput[];
  year: number;
  month: number;
  org?: Partial<OrgHeader>;
  printDate?: string;
  ordonnateurCode?: string;
}): SettlementAffSDocument[] {
  const org: OrgHeader = { ...DEFAULT_ORG_HEADER, ...opts.org };
  const printDate =
    opts.printDate ?? new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  const ordonnateurCode = opts.ordonnateurCode ?? MANDAT_AR.defaultOrdonnateurCode;

  const by: Record<SettlementAffSChannel, SettlementAffSSlipInput[]> = {
    CCP: [],
    TRESOR: [],
    BANKS: [],
  };
  for (const s of opts.slips) {
    by[paymentChannelOf(s.paymentMethodCode)].push(s);
  }

  const out: SettlementAffSDocument[] = [];
  for (const ch of ['CCP', 'TRESOR', 'BANKS'] as SettlementAffSChannel[]) {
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
