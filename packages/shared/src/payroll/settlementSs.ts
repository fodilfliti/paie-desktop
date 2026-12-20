/**
 * Settlement Décomptes SS recap (Paie_old Recape S.S NV / QReport0741NV).
 * SS + patronal 25% on montant (settlement base), by payment channel.
 * NOT monthly payslip CNAS (`cnas.ts`).
 */
import { amountInWords } from './amountWords';
import { payrollMonthYearAr } from './payrollMonthNames';
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';
import { CNAS_SS_EMPLOYER_RATE } from './cnasFr3';
import { paymentChannelOf, type PaymentChannel } from './paymentChannel';
import { MANDAT_AR } from './mandatFr3';

export type SettlementSsChannel = PaymentChannel;

export interface SettlementSsSlipInput {
  ss: number;
  /** Settlement montant — used for patronal base (like brut in monthly CNAS). */
  montant: number;
  paymentMethodCode: string | null | undefined;
  isContractuel: boolean;
}

export interface SettlementSsDocument {
  channel: SettlementSsChannel;
  year: number;
  month: number;
  periodLabel: string;
  printDate: string;
  ordonnateurCode: string;
  employeesLabel_ar: string;
  employeesLabel_fr: string;
  paymentMode_ar: string;
  paymentMode_fr: string;
  org: OrgHeader;
  headcount: number;
  ss: number;
  patronal: number;
  total: number;
  amountInWords_ar: string;
  amountInWords_fr: string;
  legacyFr3: string;
}

export const SETTLEMENT_SS_AR = {
  title: 'سند الضمان الاجتماعي — تسوية',
  subtitle: 'Recape S.S NV',
  headcount: 'عدد الموظفين :',
  ssAmount: 'مبلغ الضمان الاجتماعي بنسبة 9٪ :',
  employerShare: 'مساهمات صاحب العمل بنسبة 25٪ :',
  total: 'المجموع :',
  amountInWordsPrefix: ': تحدد هذه الحالة ب',
  period: 'فترة التسوية',
  employeesTitulaire: 'مرسمون',
  employeesContractuel: 'متعاقدون',
  employeesMixed: 'مستخدمون',
  modeCcp: 'ح ب ج',
  modeTresor: 'خزينة',
  modeBanks: 'مجموع البنوك',
  ordonnateurSign: ': الأمر بالصرف',
} as const;

export const SETTLEMENT_SS_FR = {
  title: 'Titre SS — décomptes',
  subtitle: 'Recape S.S NV',
  headcount: 'Nombre d’agents :',
  ssAmount: 'Montant sécurité sociale à 9 % :',
  employerShare: 'Part patronale à 25 % :',
  total: 'Total :',
  amountInWordsPrefix: 'Arrêté à :',
  period: 'Période décompte',
  employeesTitulaire: 'Titulaires',
  employeesContractuel: 'Contractuels',
  employeesMixed: 'Agents',
  modeCcp: 'CCP',
  modeTresor: 'Trésor',
  modeBanks: 'Banques',
  ordonnateurSign: 'Ordonnateur :',
} as const;

export type SettlementSsLabels = typeof SETTLEMENT_SS_AR | typeof SETTLEMENT_SS_FR;

export function settlementSsLabels(locale: 'ar' | 'fr'): SettlementSsLabels {
  return locale === 'fr' ? SETTLEMENT_SS_FR : SETTLEMENT_SS_AR;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function employeeMix(slips: SettlementSsSlipInput[]): { ar: string; fr: string } {
  const anyTit = slips.some((s) => !s.isContractuel);
  const anyCont = slips.some((s) => s.isContractuel);
  if (anyTit && anyCont) {
    return { ar: SETTLEMENT_SS_AR.employeesMixed, fr: SETTLEMENT_SS_FR.employeesMixed };
  }
  if (anyCont) {
    return {
      ar: SETTLEMENT_SS_AR.employeesContractuel,
      fr: SETTLEMENT_SS_FR.employeesContractuel,
    };
  }
  return {
    ar: SETTLEMENT_SS_AR.employeesTitulaire,
    fr: SETTLEMENT_SS_FR.employeesTitulaire,
  };
}

function paymentModeFor(channel: SettlementSsChannel): { ar: string; fr: string } {
  if (channel === 'CCP') {
    return { ar: SETTLEMENT_SS_AR.modeCcp, fr: SETTLEMENT_SS_FR.modeCcp };
  }
  if (channel === 'TRESOR') {
    return { ar: SETTLEMENT_SS_AR.modeTresor, fr: SETTLEMENT_SS_FR.modeTresor };
  }
  return { ar: SETTLEMENT_SS_AR.modeBanks, fr: SETTLEMENT_SS_FR.modeBanks };
}

function buildOne(
  channel: SettlementSsChannel,
  slips: SettlementSsSlipInput[],
  opts: {
    year: number;
    month: number;
    org: OrgHeader;
    printDate: string;
    ordonnateurCode: string;
  },
): SettlementSsDocument | null {
  const withSs = slips.filter((s) => round2(s.ss) > 0 || round2(s.montant) > 0);
  if (withSs.length === 0) return null;

  const ss = round2(withSs.reduce((a, s) => a + s.ss, 0));
  const montant = round2(withSs.reduce((a, s) => a + s.montant, 0));
  const patronal = round2(montant * CNAS_SS_EMPLOYER_RATE);
  const total = round2(ss + patronal);
  if (total <= 0) return null;

  const mix = employeeMix(withSs);
  const mode = paymentModeFor(channel);

  return {
    channel,
    year: opts.year,
    month: opts.month,
    periodLabel: payrollMonthYearAr(opts.month, opts.year),
    printDate: opts.printDate,
    ordonnateurCode: opts.ordonnateurCode,
    employeesLabel_ar: mix.ar,
    employeesLabel_fr: mix.fr,
    paymentMode_ar: mode.ar,
    paymentMode_fr: mode.fr,
    org: opts.org,
    headcount: withSs.length,
    ss,
    patronal,
    total,
    amountInWords_ar: amountInWords(total, 'ar'),
    amountInWords_fr: amountInWords(total, 'fr'),
    legacyFr3: 'QReport0741NV',
  };
}

/** Build CCP / TRESOR / BANKS SS pages from settlement lines (skip empty). */
export function buildSettlementSsDocuments(opts: {
  slips: SettlementSsSlipInput[];
  year: number;
  month: number;
  org?: Partial<OrgHeader>;
  printDate?: string;
  ordonnateurCode?: string;
}): SettlementSsDocument[] {
  const org: OrgHeader = { ...DEFAULT_ORG_HEADER, ...opts.org };
  const printDate =
    opts.printDate ?? new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  const ordonnateurCode = opts.ordonnateurCode ?? MANDAT_AR.defaultOrdonnateurCode;

  const by: Record<SettlementSsChannel, SettlementSsSlipInput[]> = {
    CCP: [],
    TRESOR: [],
    BANKS: [],
  };
  for (const s of opts.slips) {
    by[paymentChannelOf(s.paymentMethodCode)].push(s);
  }

  const out: SettlementSsDocument[] = [];
  for (const ch of ['CCP', 'TRESOR', 'BANKS'] as SettlementSsChannel[]) {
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
