/**
 * Selective 0711NV / 0711NVV IFR–mandat channel recaps (Paie_old etat07 Button14 / Button23).
 * Aggregate totals from settlement lines — not the full 071* farm.
 */
import { amountInWords } from './amountWords';
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';
import { paymentChannelOf, type PaymentChannel } from './paymentChannel';
import { MANDAT_AR } from './mandatFr3';

export type Settlement0711Channel = PaymentChannel | 'BANKS_TRESOR';

/** Button14 = full channel×scope; Button23 Recape Aff S = titulaires CCP + BANKS∪TRESOR. */
export type Settlement0711Variant = '0711NV' | '0711NVV';

/** IFR budget label switch (legacy edit2 / QRLabel78). */
export type Settlement0711IfrMotif = 'ifr' | 'su';

export interface Settlement0711SlipInput {
  base: number;
  montant: number;
  irg: number;
  ss: number;
  ifr: number;
  net: number;
  paymentMethodCode: string | null | undefined;
  isContractuel: boolean;
}

export interface Settlement0711Totals {
  base: number;
  montant: number;
  irg: number;
  ss: number;
  ifr: number;
  net: number;
}

export interface Settlement0711Document {
  variant: Settlement0711Variant;
  channel: Settlement0711Channel;
  isContractuel: boolean;
  ifrMotif: Settlement0711IfrMotif;
  year: number;
  month: number;
  printDate: string;
  ordonnateurCode: string;
  bordereau: string;
  motifLabel_ar: string;
  motifLabel_fr: string;
  budgetCode: string;
  employeesLabel_ar: string;
  employeesLabel_fr: string;
  paymentMode_ar: string;
  paymentMode_fr: string;
  org: OrgHeader;
  headcount: number;
  totals: Settlement0711Totals;
  amountInWords_ar: string;
  amountInWords_fr: string;
  legacyFr3: string;
}

export const SETTLEMENT_0711_AR = {
  titleNv: 'حالة الدفع IFR — تسوية (0711NV)',
  titleNvv: 'Recape Aff.S — تسوية (0711NVV)',
  subtitle: 'مجاميع القناة × الفئة',
  period: 'فترة التسوية',
  bordereau: 'رقم الحوالة',
  headcount: 'عدد الموظفين :',
  base: 'الأساس',
  montant: 'المبلغ',
  irg: 'IRG',
  ss: 'SS',
  ifr: 'IFR',
  net: 'الصافي',
  total: 'المجموع',
  motifIfr: 'منحة التمدرس',
  motifSu: 'منحة الأجر الوحيد',
  budgetIfr: '15000/15120',
  budgetSu: '15000/15130',
  employeesTitulaire: 'المرسمون',
  employeesContractuel: 'المتعاقدون',
  modeCcp: 'ح ب ج',
  modeTresor: 'خزينة',
  modeBanks: 'مجموع البنوك',
  modeBanksTresor: 'مجموع البنوك + خزينة',
  ordonnateurSign: ': الأمر بالصرف',
} as const;

export const SETTLEMENT_0711_FR = {
  titleNv: 'État de paiement IFR — décomptes (0711NV)',
  titleNvv: 'Recape Aff.S — décomptes (0711NVV)',
  subtitle: 'Totaux canal × catégorie',
  period: 'Période décompte',
  bordereau: 'N° mandat',
  headcount: 'Nombre d’agents :',
  base: 'Base',
  montant: 'Montant',
  irg: 'IRG',
  ss: 'SS',
  ifr: 'IFR',
  net: 'Net',
  total: 'Total',
  motifIfr: 'Prime de scolarité',
  motifSu: 'Salaire unique',
  budgetIfr: '15000/15120',
  budgetSu: '15000/15130',
  employeesTitulaire: 'Titulaires',
  employeesContractuel: 'Contractuels',
  modeCcp: 'CCP',
  modeTresor: 'Trésor',
  modeBanks: 'Banques',
  modeBanksTresor: 'Banques + Trésor',
  ordonnateurSign: 'Ordonnateur :',
} as const;

export type Settlement0711Labels = typeof SETTLEMENT_0711_AR | typeof SETTLEMENT_0711_FR;

export function settlement0711Labels(locale: 'ar' | 'fr'): Settlement0711Labels {
  return locale === 'fr' ? SETTLEMENT_0711_FR : SETTLEMENT_0711_AR;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function paymentModeFor(channel: Settlement0711Channel): { ar: string; fr: string } {
  if (channel === 'CCP') {
    return { ar: SETTLEMENT_0711_AR.modeCcp, fr: SETTLEMENT_0711_FR.modeCcp };
  }
  if (channel === 'TRESOR') {
    return { ar: SETTLEMENT_0711_AR.modeTresor, fr: SETTLEMENT_0711_FR.modeTresor };
  }
  if (channel === 'BANKS_TRESOR') {
    return {
      ar: SETTLEMENT_0711_AR.modeBanksTresor,
      fr: SETTLEMENT_0711_FR.modeBanksTresor,
    };
  }
  return { ar: SETTLEMENT_0711_AR.modeBanks, fr: SETTLEMENT_0711_FR.modeBanks };
}

/** Button14 mandat offsets from edit3. */
export function settlement0711MandatOffset(
  channel: Settlement0711Channel,
  isContractuel: boolean,
): number {
  if (channel === 'BANKS_TRESOR') return 2;
  if (isContractuel) {
    if (channel === 'CCP') return 3;
    if (channel === 'BANKS') return 4;
    return 3;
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

function motifLabels(motif: Settlement0711IfrMotif): {
  ar: string;
  fr: string;
  budget: string;
} {
  if (motif === 'su') {
    return {
      ar: SETTLEMENT_0711_AR.motifSu,
      fr: SETTLEMENT_0711_FR.motifSu,
      budget: SETTLEMENT_0711_AR.budgetSu,
    };
  }
  return {
    ar: SETTLEMENT_0711_AR.motifIfr,
    fr: SETTLEMENT_0711_FR.motifIfr,
    budget: SETTLEMENT_0711_AR.budgetIfr,
  };
}

function sumSlips(slips: Settlement0711SlipInput[]): Settlement0711Totals {
  return {
    base: round2(slips.reduce((a, s) => a + s.base, 0)),
    montant: round2(slips.reduce((a, s) => a + s.montant, 0)),
    irg: round2(slips.reduce((a, s) => a + s.irg, 0)),
    ss: round2(slips.reduce((a, s) => a + s.ss, 0)),
    ifr: round2(slips.reduce((a, s) => a + s.ifr, 0)),
    net: round2(slips.reduce((a, s) => a + s.net, 0)),
  };
}

function buildOne(
  variant: Settlement0711Variant,
  channel: Settlement0711Channel,
  isContractuel: boolean,
  slips: Settlement0711SlipInput[],
  opts: {
    year: number;
    month: number;
    org: OrgHeader;
    printDate: string;
    ordonnateurCode: string;
    bordereauBase: number;
    bordereauWidth: number;
    ifrMotif: Settlement0711IfrMotif;
  },
): Settlement0711Document | null {
  const active = slips.filter(
    (s) =>
      round2(s.net) > 0 ||
      round2(s.ifr) > 0 ||
      round2(s.ss) > 0 ||
      round2(s.irg) > 0 ||
      round2(s.montant) > 0,
  );
  if (active.length === 0) return null;

  const totals = sumSlips(active);
  if (
    totals.net <= 0 &&
    totals.ifr <= 0 &&
    totals.ss <= 0 &&
    totals.irg <= 0 &&
    totals.montant <= 0
  ) {
    return null;
  }

  const mode = paymentModeFor(channel);
  const employees = isContractuel
    ? {
        ar: SETTLEMENT_0711_AR.employeesContractuel,
        fr: SETTLEMENT_0711_FR.employeesContractuel,
      }
    : {
        ar: SETTLEMENT_0711_AR.employeesTitulaire,
        fr: SETTLEMENT_0711_FR.employeesTitulaire,
      };
  const motif = motifLabels(opts.ifrMotif);
  const offset = settlement0711MandatOffset(channel, isContractuel);

  return {
    variant,
    channel,
    isContractuel,
    ifrMotif: opts.ifrMotif,
    year: opts.year,
    month: opts.month,
    printDate: opts.printDate,
    ordonnateurCode: opts.ordonnateurCode,
    bordereau: formatBordereau(opts.bordereauBase, offset, opts.bordereauWidth),
    motifLabel_ar: motif.ar,
    motifLabel_fr: motif.fr,
    budgetCode: motif.budget,
    employeesLabel_ar: employees.ar,
    employeesLabel_fr: employees.fr,
    paymentMode_ar: mode.ar,
    paymentMode_fr: mode.fr,
    org: opts.org,
    headcount: active.length,
    totals,
    amountInWords_ar: amountInWords(totals.net > 0 ? totals.net : totals.ifr, 'ar'),
    amountInWords_fr: amountInWords(totals.net > 0 ? totals.net : totals.ifr, 'fr'),
    legacyFr3: variant === '0711NVV' ? 'qreport0711NVV' : 'QReport0711NV',
  };
}

function commonOpts(opts: {
  year: number;
  month: number;
  org?: Partial<OrgHeader>;
  printDate?: string;
  ordonnateurCode?: string;
  bordereau?: string;
  ifrMotif?: Settlement0711IfrMotif;
}) {
  const org: OrgHeader = { ...DEFAULT_ORG_HEADER, ...opts.org };
  const printDate =
    opts.printDate ?? new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  const ordonnateurCode = opts.ordonnateurCode ?? MANDAT_AR.defaultOrdonnateurCode;
  const bordereauRaw = (opts.bordereau ?? '').trim() || '000010';
  return {
    year: opts.year,
    month: opts.month,
    org,
    printDate,
    ordonnateurCode,
    bordereauBase: parseBordereauBase(bordereauRaw),
    bordereauWidth: Math.max(bordereauRaw.replace(/\D/g, '').length, 1),
    ifrMotif: opts.ifrMotif ?? ('ifr' as Settlement0711IfrMotif),
  };
}

/**
 * QReport0711NV — up to 6 pages: CCP|TRESOR|BANKS × tit|cont.
 */
export function buildSettlement0711NvDocuments(opts: {
  slips: Settlement0711SlipInput[];
  year: number;
  month: number;
  org?: Partial<OrgHeader>;
  printDate?: string;
  ordonnateurCode?: string;
  bordereau?: string;
  ifrMotif?: Settlement0711IfrMotif;
}): Settlement0711Document[] {
  const base = commonOpts(opts);
  const buckets: Record<
    PaymentChannel,
    { tit: Settlement0711SlipInput[]; cont: Settlement0711SlipInput[] }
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

  const out: Settlement0711Document[] = [];
  for (const ch of ['CCP', 'TRESOR', 'BANKS'] as PaymentChannel[]) {
    for (const isCont of [false, true]) {
      const slips = isCont ? buckets[ch].cont : buckets[ch].tit;
      const doc = buildOne('0711NV', ch, isCont, slips, base);
      if (doc) out.push(doc);
    }
  }
  return out;
}

/**
 * qreport0711NVV (Recape Aff S) — titulaires only: BANKS∪TRESOR + CCP.
 */
export function buildSettlement0711NvvDocuments(opts: {
  slips: Settlement0711SlipInput[];
  year: number;
  month: number;
  org?: Partial<OrgHeader>;
  printDate?: string;
  ordonnateurCode?: string;
  bordereau?: string;
  ifrMotif?: Settlement0711IfrMotif;
}): Settlement0711Document[] {
  const base = commonOpts(opts);
  const tit = opts.slips.filter((s) => !s.isContractuel);
  const banksTresor = tit.filter((s) => {
    const ch = paymentChannelOf(s.paymentMethodCode);
    return ch === 'BANKS' || ch === 'TRESOR';
  });
  const ccp = tit.filter((s) => paymentChannelOf(s.paymentMethodCode) === 'CCP');

  const out: Settlement0711Document[] = [];
  const a = buildOne('0711NVV', 'BANKS_TRESOR', false, banksTresor, base);
  if (a) out.push(a);
  const b = buildOne('0711NVV', 'CCP', false, ccp, base);
  if (b) out.push(b);
  return out;
}
