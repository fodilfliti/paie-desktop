/**
 * Settlement Décomptes IRG recap (Paie_old Recape IRG / QRIRG_Decomptes).
 * Pages = payment channel × titulaire|contractuel (skip empty).
 */
import { amountInWords } from './amountWords';
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';
import { paymentChannelOf, type PaymentChannel } from './paymentChannel';
import { MANDAT_AR } from './mandatFr3';

export type SettlementIrgChannel = PaymentChannel;

export interface SettlementIrgSlipInput {
  irg: number;
  paymentMethodCode: string | null | undefined;
  isContractuel: boolean;
}

export interface SettlementIrgDocument {
  channel: SettlementIrgChannel;
  isContractuel: boolean;
  year: number;
  month: number;
  printDate: string;
  ordonnateurCode: string;
  employeesLabel_ar: string;
  employeesLabel_fr: string;
  paymentMode_ar: string;
  paymentMode_fr: string;
  org: OrgHeader;
  headcount: number;
  totalIrg: number;
  amountInWords_ar: string;
  amountInWords_fr: string;
  legacyFr3: string;
}

export const SETTLEMENT_IRG_AR = {
  title: 'Recape IRG — تسوية',
  subtitle: 'اقتطاع الضريبة على الدخل الإجمالي',
  headcount: 'عدد الموظفين :',
  irgAmount: 'مجموع IRG :',
  amountInWordsPrefix: ': يحدد المبلغ ب',
  period: 'فترة التسوية',
  employeesTitulaire: 'المرسمون',
  employeesContractuel: 'المتعاقدون',
  modeCcp: 'ح ب ج',
  modeTresor: 'خزينة',
  modeBanks: 'مجموع البنوك',
  ordonnateurSign: ': الأمر بالصرف',
} as const;

export const SETTLEMENT_IRG_FR = {
  title: 'Recape IRG — décomptes',
  subtitle: 'Retenue IRG',
  headcount: 'Nombre d’agents :',
  irgAmount: 'Total IRG :',
  amountInWordsPrefix: 'Arrêté à :',
  period: 'Période décompte',
  employeesTitulaire: 'Titulaires',
  employeesContractuel: 'Contractuels',
  modeCcp: 'CCP',
  modeTresor: 'Trésor',
  modeBanks: 'Banques',
  ordonnateurSign: 'Ordonnateur :',
} as const;

export type SettlementIrgLabels = typeof SETTLEMENT_IRG_AR | typeof SETTLEMENT_IRG_FR;

export function settlementIrgLabels(locale: 'ar' | 'fr'): SettlementIrgLabels {
  return locale === 'fr' ? SETTLEMENT_IRG_FR : SETTLEMENT_IRG_AR;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function paymentModeFor(channel: SettlementIrgChannel): { ar: string; fr: string } {
  if (channel === 'CCP') {
    return { ar: SETTLEMENT_IRG_AR.modeCcp, fr: SETTLEMENT_IRG_FR.modeCcp };
  }
  if (channel === 'TRESOR') {
    return { ar: SETTLEMENT_IRG_AR.modeTresor, fr: SETTLEMENT_IRG_FR.modeTresor };
  }
  return { ar: SETTLEMENT_IRG_AR.modeBanks, fr: SETTLEMENT_IRG_FR.modeBanks };
}

function buildOne(
  channel: SettlementIrgChannel,
  isContractuel: boolean,
  slips: SettlementIrgSlipInput[],
  opts: {
    year: number;
    month: number;
    org: OrgHeader;
    printDate: string;
    ordonnateurCode: string;
  },
): SettlementIrgDocument | null {
  const withIrg = slips.filter((s) => round2(s.irg) > 0);
  if (withIrg.length === 0) return null;

  const totalIrg = round2(withIrg.reduce((a, s) => a + s.irg, 0));
  if (totalIrg <= 0) return null;

  const mode = paymentModeFor(channel);
  const employees = isContractuel
    ? {
        ar: SETTLEMENT_IRG_AR.employeesContractuel,
        fr: SETTLEMENT_IRG_FR.employeesContractuel,
      }
    : {
        ar: SETTLEMENT_IRG_AR.employeesTitulaire,
        fr: SETTLEMENT_IRG_FR.employeesTitulaire,
      };

  return {
    channel,
    isContractuel,
    year: opts.year,
    month: opts.month,
    printDate: opts.printDate,
    ordonnateurCode: opts.ordonnateurCode,
    employeesLabel_ar: employees.ar,
    employeesLabel_fr: employees.fr,
    paymentMode_ar: mode.ar,
    paymentMode_fr: mode.fr,
    org: opts.org,
    headcount: withIrg.length,
    totalIrg,
    amountInWords_ar: amountInWords(totalIrg, 'ar'),
    amountInWords_fr: amountInWords(totalIrg, 'fr'),
    legacyFr3: 'QRIRG_Decomptes',
  };
}

/**
 * Build up to 6 pages: CCP|TRESOR|BANKS × titulaire|contractuel (skip empty).
 */
export function buildSettlementIrgDocuments(opts: {
  slips: SettlementIrgSlipInput[];
  year: number;
  month: number;
  org?: Partial<OrgHeader>;
  printDate?: string;
  ordonnateurCode?: string;
}): SettlementIrgDocument[] {
  const org: OrgHeader = { ...DEFAULT_ORG_HEADER, ...opts.org };
  const printDate =
    opts.printDate ?? new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  const ordonnateurCode = opts.ordonnateurCode ?? MANDAT_AR.defaultOrdonnateurCode;

  const buckets: Record<
    SettlementIrgChannel,
    { tit: SettlementIrgSlipInput[]; cont: SettlementIrgSlipInput[] }
  > = {
    CCP: { tit: [], cont: [] },
    TRESOR: { tit: [], cont: [] },
    BANKS: { tit: [], cont: [] },
  };

  for (const s of opts.slips) {
    const ch = paymentChannelOf(s.paymentMethodCode);
    if (s.isContractuel) buckets[ch].cont.push(s);
    else buckets[ch].tit.push(s);
  }

  const out: SettlementIrgDocument[] = [];
  for (const ch of ['CCP', 'TRESOR', 'BANKS'] as SettlementIrgChannel[]) {
    for (const isCont of [false, true]) {
      const slips = isCont ? buckets[ch].cont : buckets[ch].tit;
      const doc = buildOne(ch, isCont, slips, {
        year: opts.year,
        month: opts.month,
        org,
        printDate,
        ordonnateurCode,
      });
      if (doc) out.push(doc);
    }
  }
  return out;
}
