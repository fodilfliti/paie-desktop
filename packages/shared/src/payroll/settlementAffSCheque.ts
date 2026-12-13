/**
 * Settlement Aff.S cheque list (Paie_old qreport083NVV / Button13).
 * Richer bordereau + cheque/objet edits vs Aff.S virement (qreport083NVVV).
 * Pages = payment channel × titulaire|contractuel (skip empty).
 */
import { amountInWords } from './amountWords';
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';
import { paymentChannelOf, type PaymentChannel } from './paymentChannel';
import { MANDAT_AR } from './mandatFr3';
import { sortPaymentWorkers } from './sortPaymentWorkers';

export type SettlementAffSChequeChannel = PaymentChannel;

export interface SettlementAffSChequeSlipInput {
  matricule: string;
  fullName: string;
  account?: string | null;
  net: number;
  paymentMethodCode: string | null | undefined;
  isContractuel: boolean;
  indexNo?: number | null;
  degree?: string | number | null;
}

export interface SettlementAffSChequeRow {
  lineNo: number;
  matricule: string;
  fullName: string;
  account: string;
  net: number;
}

export interface SettlementAffSChequeDocument {
  channel: SettlementAffSChequeChannel;
  isContractuel: boolean;
  year: number;
  month: number;
  printDate: string;
  ordonnateurCode: string;
  /** Mandat / bordereau number for this page (legacy edit3 + offset). */
  bordereau: string;
  /** Cheque / objet label (legacy edit2 → QRLabel2). */
  chequeObject: string;
  employeesLabel_ar: string;
  employeesLabel_fr: string;
  paymentMode_ar: string;
  paymentMode_fr: string;
  org: OrgHeader;
  rows: SettlementAffSChequeRow[];
  totalNet: number;
  amountInWords_ar: string;
  amountInWords_fr: string;
  headcount: number;
  legacyFr3: string;
}

export const SETTLEMENT_AFFS_CHEQUE_AR = {
  title: 'إشعار شيك Aff.S — تسوية',
  subtitle: 'Chèque Aff.S',
  matricule: 'الرقم',
  name: 'الاسم واللقب',
  account: 'رقم الحساب',
  net: 'الصافي',
  total: 'المجموع',
  period: 'فترة التسوية',
  bordereau: 'رقم الحوالة',
  chequeObject: 'موضوع الشيك',
  employeesTitulaire: 'المرسمون',
  employeesContractuel: 'المتعاقدون',
  modeCcp: 'ح ب ج',
  modeTresor: 'خزينة',
  modeBanks: 'مجموع البنوك',
} as const;

export const SETTLEMENT_AFFS_CHEQUE_FR = {
  title: 'Avis chèque Aff.S — décomptes',
  subtitle: 'Chèque Aff.S',
  matricule: 'Matricule',
  name: 'Nom et prénom',
  account: 'N° compte',
  net: 'Net',
  total: 'Total',
  period: 'Période décompte',
  bordereau: 'N° mandat',
  chequeObject: 'Objet chèque',
  employeesTitulaire: 'Titulaires',
  employeesContractuel: 'Contractuels',
  modeCcp: 'CCP',
  modeTresor: 'Trésor',
  modeBanks: 'Banques',
} as const;

export type SettlementAffSChequeLabels =
  | typeof SETTLEMENT_AFFS_CHEQUE_AR
  | typeof SETTLEMENT_AFFS_CHEQUE_FR;

export function settlementAffSChequeLabels(
  locale: 'ar' | 'fr',
): SettlementAffSChequeLabels {
  return locale === 'fr' ? SETTLEMENT_AFFS_CHEQUE_FR : SETTLEMENT_AFFS_CHEQUE_AR;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function paymentModeFor(channel: SettlementAffSChequeChannel): { ar: string; fr: string } {
  if (channel === 'CCP') {
    return { ar: SETTLEMENT_AFFS_CHEQUE_AR.modeCcp, fr: SETTLEMENT_AFFS_CHEQUE_FR.modeCcp };
  }
  if (channel === 'TRESOR') {
    return { ar: SETTLEMENT_AFFS_CHEQUE_AR.modeTresor, fr: SETTLEMENT_AFFS_CHEQUE_FR.modeTresor };
  }
  return { ar: SETTLEMENT_AFFS_CHEQUE_AR.modeBanks, fr: SETTLEMENT_AFFS_CHEQUE_FR.modeBanks };
}

/** Legacy Button13 mandat offsets from edit3 base. */
export function affSChequeMandatOffset(
  channel: SettlementAffSChequeChannel,
  isContractuel: boolean,
): number {
  if (isContractuel) {
    if (channel === 'CCP') return 3;
    if (channel === 'BANKS') return 4;
    return 3; // TRESOR cont → same as CCP cont in practice
  }
  if (channel === 'CCP') return 0;
  if (channel === 'TRESOR') return 1;
  return 2;
}

function parseBordereauBase(raw: string | undefined): number {
  const digits = (raw ?? '').replace(/\D/g, '');
  if (!digits) return 0;
  const n = Number.parseInt(digits, 10);
  return Number.isFinite(n) ? n : 0;
}

function formatBordereau(base: number, offset: number, width: number): string {
  const n = base + offset;
  const s = String(Math.max(0, n));
  return s.padStart(Math.max(width, s.length), '0');
}

function buildOne(
  channel: SettlementAffSChequeChannel,
  isContractuel: boolean,
  slips: SettlementAffSChequeSlipInput[],
  opts: {
    year: number;
    month: number;
    org: OrgHeader;
    printDate: string;
    ordonnateurCode: string;
    bordereauBase: number;
    bordereauWidth: number;
    chequeObject: string;
  },
): SettlementAffSChequeDocument | null {
  const withNet = slips.filter((s) => round2(s.net) > 0);
  if (withNet.length === 0) return null;

  const sorted = sortPaymentWorkers(withNet);
  const rows: SettlementAffSChequeRow[] = sorted.map((s, i) => ({
    lineNo: i + 1,
    matricule: s.matricule,
    fullName: s.fullName,
    account: (s.account ?? '').trim(),
    net: round2(s.net),
  }));
  const totalNet = round2(rows.reduce((a, r) => a + r.net, 0));
  const mode = paymentModeFor(channel);
  const employees = isContractuel
    ? {
        ar: SETTLEMENT_AFFS_CHEQUE_AR.employeesContractuel,
        fr: SETTLEMENT_AFFS_CHEQUE_FR.employeesContractuel,
      }
    : {
        ar: SETTLEMENT_AFFS_CHEQUE_AR.employeesTitulaire,
        fr: SETTLEMENT_AFFS_CHEQUE_FR.employeesTitulaire,
      };
  const offset = affSChequeMandatOffset(channel, isContractuel);

  return {
    channel,
    isContractuel,
    year: opts.year,
    month: opts.month,
    printDate: opts.printDate,
    ordonnateurCode: opts.ordonnateurCode,
    bordereau: formatBordereau(opts.bordereauBase, offset, opts.bordereauWidth),
    chequeObject: opts.chequeObject,
    employeesLabel_ar: employees.ar,
    employeesLabel_fr: employees.fr,
    paymentMode_ar: mode.ar,
    paymentMode_fr: mode.fr,
    org: opts.org,
    rows,
    totalNet,
    amountInWords_ar: amountInWords(totalNet, 'ar'),
    amountInWords_fr: amountInWords(totalNet, 'fr'),
    headcount: rows.length,
    legacyFr3: 'qreport083NVV',
  };
}

/**
 * Build up to 6 pages: CCP|TRESOR|BANKS × titulaire|contractuel (skip empty).
 */
export function buildSettlementAffSChequeDocuments(opts: {
  slips: SettlementAffSChequeSlipInput[];
  year: number;
  month: number;
  org?: Partial<OrgHeader>;
  printDate?: string;
  ordonnateurCode?: string;
  /** Base mandat (legacy edit3); page offsets applied per channel × scope. */
  bordereau?: string;
  /** Cheque / objet text (legacy edit2). */
  chequeObject?: string;
}): SettlementAffSChequeDocument[] {
  const org: OrgHeader = { ...DEFAULT_ORG_HEADER, ...opts.org };
  const printDate =
    opts.printDate ?? new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  const ordonnateurCode = opts.ordonnateurCode ?? MANDAT_AR.defaultOrdonnateurCode;
  const bordereauRaw = (opts.bordereau ?? '').trim() || '000010';
  const bordereauBase = parseBordereauBase(bordereauRaw);
  const bordereauWidth = Math.max(bordereauRaw.replace(/\D/g, '').length, 1);
  const chequeObject = (opts.chequeObject ?? '').trim() || 'Aff.S';

  const buckets: Record<
    SettlementAffSChequeChannel,
    { tit: SettlementAffSChequeSlipInput[]; cont: SettlementAffSChequeSlipInput[] }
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

  const out: SettlementAffSChequeDocument[] = [];
  for (const ch of ['CCP', 'TRESOR', 'BANKS'] as SettlementAffSChequeChannel[]) {
    for (const isCont of [false, true]) {
      const slips = isCont ? buckets[ch].cont : buckets[ch].tit;
      const doc = buildOne(ch, isCont, slips, {
        year: opts.year,
        month: opts.month,
        org,
        printDate,
        ordonnateurCode,
        bordereauBase,
        bordereauWidth,
        chequeObject,
      });
      if (doc) out.push(doc);
    }
  }
  return out;
}
