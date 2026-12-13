/**
 * Bancaire Aff.S 2 — per-employee avis de virement (Paie_old QReport085NVVVV / Button24).
 * Sibling of Aff.S virement list; one slip page per worker with net > 0.
 */
import { amountInWords } from './amountWords';
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';
import { paymentChannelOf, type PaymentChannel } from './paymentChannel';
import { MANDAT_AR } from './mandatFr3';
import { comparePaymentWorkers } from './sortPaymentWorkers';

export type SettlementAffSBancaireChannel = PaymentChannel;

export interface SettlementAffSBancaireSlipInput {
  matricule: string;
  lastName: string;
  firstName: string;
  fullName: string;
  account?: string | null;
  gradeLabel?: string | null;
  cnasNumber?: string | null;
  net: number;
  paymentMethodCode: string | null | undefined;
  isContractuel: boolean;
  indexNo?: number | null;
  degree?: string | number | null;
}

export interface SettlementAffSBancaireDocument {
  channel: SettlementAffSBancaireChannel;
  year: number;
  month: number;
  printDate: string;
  ordonnateurCode: string;
  bordereau: string;
  paymentMode_ar: string;
  paymentMode_fr: string;
  employeesLabel_ar: string;
  employeesLabel_fr: string;
  org: OrgHeader;
  matricule: string;
  lastName: string;
  firstName: string;
  fullName: string;
  account: string;
  gradeLabel: string;
  cnasNumber: string;
  net: number;
  amountInWords_ar: string;
  amountInWords_fr: string;
  legacyFr3: string;
}

export const SETTLEMENT_AFFS_BANCAIRE_AR = {
  title: 'إشعار بنكي Aff.S 2',
  subtitle: 'Avis de virement — Aff.S',
  ordre: 'أمر التحويل',
  matricule: 'الرقم',
  lastName: 'اللقب',
  firstName: 'الاسم',
  account: 'رقم الحساب / RIB',
  grade: 'الرتبة',
  cnas: 'رقم الضمان',
  net: 'المبلغ الصافي',
  period: 'فترة التسوية',
  bordereau: 'رقم الحوالة',
  employeesTitulaire: 'مرسم',
  employeesContractuel: 'متعاقد',
  modeCcp: 'ح ب ج',
  modeTresor: 'خزينة',
  modeBanks: 'بنك',
  ordonnateurSign: ': الأمر بالصرف',
} as const;

export const SETTLEMENT_AFFS_BANCAIRE_FR = {
  title: 'Bancaire Aff.S 2',
  subtitle: 'Avis de virement — Aff.S',
  ordre: 'Ordre de virement',
  matricule: 'Matricule',
  lastName: 'Nom',
  firstName: 'Prénom',
  account: 'N° compte / RIB',
  grade: 'Grade',
  cnas: 'N° CNAS',
  net: 'Montant net',
  period: 'Période décompte',
  bordereau: 'N° mandat',
  employeesTitulaire: 'Titulaire',
  employeesContractuel: 'Contractuel',
  modeCcp: 'CCP',
  modeTresor: 'Trésor',
  modeBanks: 'Banque',
  ordonnateurSign: 'Ordonnateur :',
} as const;

export type SettlementAffSBancaireLabels =
  | typeof SETTLEMENT_AFFS_BANCAIRE_AR
  | typeof SETTLEMENT_AFFS_BANCAIRE_FR;

export function settlementAffSBancaireLabels(
  locale: 'ar' | 'fr',
): SettlementAffSBancaireLabels {
  return locale === 'fr' ? SETTLEMENT_AFFS_BANCAIRE_FR : SETTLEMENT_AFFS_BANCAIRE_AR;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function paymentModeFor(channel: SettlementAffSBancaireChannel): { ar: string; fr: string } {
  if (channel === 'CCP') {
    return { ar: SETTLEMENT_AFFS_BANCAIRE_AR.modeCcp, fr: SETTLEMENT_AFFS_BANCAIRE_FR.modeCcp };
  }
  if (channel === 'TRESOR') {
    return {
      ar: SETTLEMENT_AFFS_BANCAIRE_AR.modeTresor,
      fr: SETTLEMENT_AFFS_BANCAIRE_FR.modeTresor,
    };
  }
  return { ar: SETTLEMENT_AFFS_BANCAIRE_AR.modeBanks, fr: SETTLEMENT_AFFS_BANCAIRE_FR.modeBanks };
}

/** Legacy Button24: CCP = base; TRESOR/BANKS = base+1. */
function mandatOffset(channel: SettlementAffSBancaireChannel): number {
  return channel === 'CCP' ? 0 : 1;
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

/**
 * One avis page per slip with net > 0, ordered by channel then name.
 */
export function buildSettlementAffSBancaireDocuments(opts: {
  slips: SettlementAffSBancaireSlipInput[];
  year: number;
  month: number;
  org?: Partial<OrgHeader>;
  printDate?: string;
  ordonnateurCode?: string;
  bordereau?: string;
}): SettlementAffSBancaireDocument[] {
  const org: OrgHeader = { ...DEFAULT_ORG_HEADER, ...opts.org };
  const printDate =
    opts.printDate ?? new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  const ordonnateurCode = opts.ordonnateurCode ?? MANDAT_AR.defaultOrdonnateurCode;
  const bordereauRaw = (opts.bordereau ?? '').trim() || '000010';
  const bordereauBase = parseBordereauBase(bordereauRaw);
  const bordereauWidth = Math.max(bordereauRaw.replace(/\D/g, '').length, 1);

  const withNet = opts.slips.filter((s) => round2(s.net) > 0);
  const channelOrder: SettlementAffSBancaireChannel[] = ['CCP', 'TRESOR', 'BANKS'];
  const sorted = [...withNet].sort((a, b) => {
    const ca = channelOrder.indexOf(paymentChannelOf(a.paymentMethodCode));
    const cb = channelOrder.indexOf(paymentChannelOf(b.paymentMethodCode));
    if (ca !== cb) return ca - cb;
    return comparePaymentWorkers(a, b);
  });

  return sorted.map((s) => {
    const channel = paymentChannelOf(s.paymentMethodCode);
    const mode = paymentModeFor(channel);
    const net = round2(s.net);
    const employees = s.isContractuel
      ? {
          ar: SETTLEMENT_AFFS_BANCAIRE_AR.employeesContractuel,
          fr: SETTLEMENT_AFFS_BANCAIRE_FR.employeesContractuel,
        }
      : {
          ar: SETTLEMENT_AFFS_BANCAIRE_AR.employeesTitulaire,
          fr: SETTLEMENT_AFFS_BANCAIRE_FR.employeesTitulaire,
        };
    return {
      channel,
      year: opts.year,
      month: opts.month,
      printDate,
      ordonnateurCode,
      bordereau: formatBordereau(bordereauBase, mandatOffset(channel), bordereauWidth),
      paymentMode_ar: mode.ar,
      paymentMode_fr: mode.fr,
      employeesLabel_ar: employees.ar,
      employeesLabel_fr: employees.fr,
      org,
      matricule: s.matricule,
      lastName: s.lastName,
      firstName: s.firstName,
      fullName: s.fullName,
      account: (s.account ?? '').trim(),
      gradeLabel: (s.gradeLabel ?? '').trim(),
      cnasNumber: (s.cnasNumber ?? '').trim(),
      net,
      amountInWords_ar: amountInWords(net, 'ar'),
      amountInWords_fr: amountInWords(net, 'fr'),
      legacyFr3: 'QReport085NVVVV',
    };
  });
}
