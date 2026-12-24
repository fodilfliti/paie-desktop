/**
 * R4 بيان بالتحويل — Trésor avis de virement (D:\PAY\ETAT VIRMENT\*.QRP).
 * Dossier: one slice → paginated A4 portrait pages (20 workers/page).
 * Standalone menu: channel × السلك with optional hawala increment.
 */
import { amountInWords } from './amountWords';
import { payrollSubjectAr, payrollSubjectFr } from './payrollMonthNames';
import type { OrgHeader } from '../config/orgHeader';
import { DEFAULT_ORG_HEADER } from '../config/orgHeader';
import {
  DEFAULT_TRESOR_META,
  formatSubProgramCell,
  type TresorMeta,
} from '../config/tresorSettings';
import { paymentChannelOf, type PaymentChannel } from './paymentChannel';
import { padTresorMandatNo } from './tresorSlices';
import {
  tresorFormPackFromMeta,
  type TresorFormPackMeta,
} from './tresorFormHeaderHtml';
import { sortPaymentWorkers } from './sortPaymentWorkers';

export type TresorAvisChannel = PaymentChannel;
export type TresorAvisWorkerKind = 'titulaire' | 'contractuel';

export interface TresorAvisSlipInput {
  fullName: string;
  account?: string | null;
  net: number;
  paymentMethodCode: string | null | undefined;
  bankLabel_ar?: string | null;
  bankLabel_fr?: string | null;
  bankSortOrder?: number | null;
  isContractuel: boolean;
  /** الرقم الاستدلالي — sort key */
  indexNo?: number | null;
  /** درجة (نقاط) — sort key */
  degree?: string | number | null;
  /** نقاط المنصب — sort key */
  postePoints?: number | null;
}

export interface TresorAvisRow {
  beneficiary: string;
  account: string;
  amount: number;
}

export interface TresorAvisDocument {
  channel: TresorAvisChannel;
  workerKind: TresorAvisWorkerKind;
  year: number;
  month: number;
  printDate: string;
  ordonnateurCode: string;
  mandatNo: string;
  mandatDate: string;
  paymentMode_ar: string;
  paymentMode_fr: string;
  employeesLabel_ar: string;
  employeesLabel_fr: string;
  subject_ar: string;
  subject_fr: string;
  bankLabel_ar: string;
  bankLabel_fr: string;
  subProgram_ar: string;
  subProgram_fr: string;
  pack: TresorFormPackMeta;
  org: OrgHeader;
  rows: TresorAvisRow[];
  /** Total of this page. */
  total: number;
  /** Sum of all pages; set on the last page only when the slice spans several pages. */
  grandTotal?: number;
  grandTotalWords_ar?: string;
  amountInWords_ar: string;
  amountInWords_fr: string;
  headcount: number;
  pageNo: number;
  pageCount: number;
  /** Number of pages of this bank group (for BANKS) or slice (CCP/TRESOR). */
  groupPageCount: number;
  showAmountWords: boolean;
  legacyQrp: string;
}

export const TRESOR_AVIS_ROWS_PER_PAGE = 20;

export const TRESOR_AVIS_AR = {
  title: 'بيان بالتحويل',
  titleSub: 'النفقات المقيدة على الميزانية العامة للدولة',
  mandatNo: 'رقم الحوالة',
  mandatDate: 'تاريخ الحوالة',
  paymentMode: 'طريقة الدفع',
  employeesSection: 'السلك',
  subject: 'موضوع النفقة',
  fiscalYear: 'سنة التيسير',
  ordonnateur: 'رمز الآمر بصرف',
  beneficiary: 'تحديد المستفيد',
  subProgram: 'البرنامج الفرعي',
  account: 'رقم الحساب المستفيد',
  amount: 'المبلغ',
  total: 'المجموع',
  grandTotal: 'المجموع العام',
  amountWordsPrefix: 'اوقف هذا الاشعار بالتحويل بمبلغ صافي قدره ',
  employeesTitulaire: 'المرسمين',
  employeesContractuel: 'المتعاقدين',
  modeCcp: 'حساب جاري بريدي',
  modeTresor: 'الخزينة',
  modeBanks: 'حساب بنكي',
  subjectPrefix: 'دفع مرتب شهر ',
} as const;

export const TRESOR_AVIS_FR = {
  title: 'Avis de virement',
  titleSub: 'Dépenses imputées sur le budget général de l’État',
  mandatNo: 'N° mandat',
  mandatDate: 'Date du mandat',
  paymentMode: 'Mode de paiement',
  employeesSection: 'Corps',
  subject: 'Objet de la dépense',
  fiscalYear: 'Exercice',
  ordonnateur: 'Code ordonnateur',
  beneficiary: 'Bénéficiaire',
  subProgram: 'Sous-programme',
  account: 'N° compte bénéficiaire',
  amount: 'Montant',
  total: 'Total',
  grandTotal: 'Total général',
  amountWordsPrefix: 'Arrêté le présent avis de virement au montant net de ',
  employeesTitulaire: 'Titulaires',
  employeesContractuel: 'Contractuels',
  modeCcp: 'CCP',
  modeTresor: 'Trésor',
  modeBanks: 'Banque',
  subjectPrefix: 'Paiement salaires mois ',
} as const;

export function tresorAvisLabels(locale: 'ar' | 'fr') {
  return locale === 'fr' ? TRESOR_AVIS_FR : TRESOR_AVIS_AR;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function chunkSlips<T>(items: T[], size: number): T[][] {
  if (items.length === 0) return [];
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

function paymentMode(channel: TresorAvisChannel): { ar: string; fr: string } {
  if (channel === 'CCP') {
    return { ar: TRESOR_AVIS_AR.modeCcp, fr: TRESOR_AVIS_FR.modeCcp };
  }
  if (channel === 'TRESOR') {
    return { ar: TRESOR_AVIS_AR.modeTresor, fr: TRESOR_AVIS_FR.modeTresor };
  }
  return { ar: TRESOR_AVIS_AR.modeBanks, fr: TRESOR_AVIS_FR.modeBanks };
}

function legacyQrpFor(channel: TresorAvisChannel, kind: TresorAvisWorkerKind): string {
  if (kind === 'contractuel' && channel === 'CCP') return 'ETAT VIRMENT/CONTRA CCP.QRP';
  if (channel === 'CCP') return 'ETAT VIRMENT/CPP.QRP';
  if (channel === 'TRESOR') return 'ETAT VIRMENT/TRASEUR.QRP';
  return 'ETAT VIRMENT/BANK.QRP';
}

function buildPageDoc(
  chunk: TresorAvisSlipInput[],
  opts: {
    channel: TresorAvisChannel;
    workerKind: TresorAvisWorkerKind;
    year: number;
    month: number;
    org: OrgHeader;
    printDate: string;
    ordonnateurCode: string;
    mandatNo: string;
    mandatDate: string;
    subject_ar: string;
    subject_fr: string;
    paymentMode_ar: string;
    paymentMode_fr: string;
    employeesLabel_ar: string;
    employeesLabel_fr: string;
    bankLabel_ar: string;
    bankLabel_fr: string;
    pack: TresorFormPackMeta;
    subProgram_ar: string;
    subProgram_fr: string;
    pageNo: number;
    pageCount: number;
    groupPageCount: number;
  },
): TresorAvisDocument {
  const positive = chunk.filter((s) => round2(s.net) > 0);
  const rows: TresorAvisRow[] = positive.map((s) => ({
    beneficiary: s.fullName.trim(),
    account: (s.account ?? '').trim(),
    amount: round2(s.net),
  }));
  const pageTotal = round2(rows.reduce((a, r) => a + r.amount, 0));

  return {
    channel: opts.channel,
    workerKind: opts.workerKind,
    year: opts.year,
    month: opts.month,
    printDate: opts.printDate,
    ordonnateurCode: opts.ordonnateurCode,
    mandatNo: padTresorMandatNo(opts.mandatNo),
    mandatDate: opts.mandatDate,
    paymentMode_ar: opts.paymentMode_ar,
    paymentMode_fr: opts.paymentMode_fr,
    employeesLabel_ar: opts.employeesLabel_ar,
    employeesLabel_fr: opts.employeesLabel_fr,
    subject_ar: opts.subject_ar,
    subject_fr: opts.subject_fr,
    bankLabel_ar: opts.bankLabel_ar,
    bankLabel_fr: opts.bankLabel_fr,
    subProgram_ar: opts.subProgram_ar,
    subProgram_fr: opts.subProgram_fr,
    pack: opts.pack,
    org: opts.org,
    rows,
    total: pageTotal,
    amountInWords_ar: amountInWords(pageTotal, 'ar'),
    amountInWords_fr: amountInWords(pageTotal, 'fr'),
    headcount: rows.length,
    pageNo: opts.pageNo,
    pageCount: opts.pageCount,
    groupPageCount: opts.groupPageCount,
    showAmountWords: true,
    legacyQrp: legacyQrpFor(opts.channel, opts.workerKind),
  };
}

interface BankGroup {
  bankLabel_ar: string;
  bankLabel_fr: string;
  slips: TresorAvisSlipInput[];
}

/** Bank channel: one block of pages per bank (seed sort_order, then label). */
function groupByBank(
  slips: TresorAvisSlipInput[],
  fallbackAr: string,
  fallbackFr: string,
): BankGroup[] {
  const byKey = new Map<string, BankGroup & { order: number }>();
  for (const s of slips) {
    const ar = s.bankLabel_ar?.trim() || s.paymentMethodCode?.trim() || fallbackAr;
    const fr = s.bankLabel_fr?.trim() || s.paymentMethodCode?.trim() || fallbackFr;
    const order = s.bankSortOrder != null && s.bankSortOrder > 0 ? s.bankSortOrder : 999999;
    const g = byKey.get(ar);
    if (g) {
      g.slips.push(s);
      g.order = Math.min(g.order, order);
    } else {
      byKey.set(ar, { bankLabel_ar: ar, bankLabel_fr: fr, slips: [s], order });
    }
  }
  return [...byKey.values()].sort(
    (a, b) => a.order - b.order || a.bankLabel_ar.localeCompare(b.bankLabel_ar, 'ar'),
  );
}

/**
 * Dossier R4 — one slice, same mandat as R1, 20 workers/page.
 * Bank channel: pages split per bank (own page total); global total on the last page
 * only when the slice spans several pages.
 */
export function buildTresorAvisDocumentsForSlice(opts: {
  slips: TresorAvisSlipInput[];
  year: number;
  month: number;
  org: OrgHeader;
  meta: TresorMeta;
  mandatNo: string;
  mandatDate: string;
  subject_ar: string;
  subject_fr: string;
  paymentMode_ar: string;
  paymentMode_fr: string;
  employeesLabel_ar: string;
  employeesLabel_fr: string;
  bankLabel_ar: string;
  bankLabel_fr: string;
  channel: TresorAvisChannel;
  workerKind: TresorAvisWorkerKind;
  printDate?: string;
}): TresorAvisDocument[] {
  const positive = sortPaymentWorkers(
    opts.slips.filter((s) => round2(s.net) > 0),
  );
  if (positive.length === 0) return [];

  const printDate =
    opts.printDate ??
    new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  const pack = tresorFormPackFromMeta(opts.meta, {
    mandatNo: opts.mandatNo,
    mandatDate: opts.mandatDate,
    subject_ar: opts.subject_ar,
    subject_fr: opts.subject_fr,
    paymentMode_ar: opts.paymentMode_ar,
    paymentMode_fr: opts.paymentMode_fr,
  });
  const subProgram_ar = formatSubProgramCell(opts.meta, 'ar');
  const subProgram_fr = formatSubProgramCell(opts.meta, 'fr');

  const groups =
    opts.channel === 'BANKS'
      ? groupByBank(positive, opts.bankLabel_ar, opts.bankLabel_fr)
      : [{ bankLabel_ar: opts.bankLabel_ar, bankLabel_fr: opts.bankLabel_fr, slips: positive }];
  const chunks = groups.flatMap((g) => {
    const groupChunks = chunkSlips(g.slips, TRESOR_AVIS_ROWS_PER_PAGE);
    return groupChunks.map((slips) => ({
      group: g,
      slips,
      groupPageCount: groupChunks.length,
    }));
  });
  const pageCount = chunks.length;

  const docs = chunks.map(({ group, slips: chunk, groupPageCount }, i) =>
    buildPageDoc(chunk, {
      channel: opts.channel,
      workerKind: opts.workerKind,
      year: opts.year,
      month: opts.month,
      org: opts.org,
      printDate,
      ordonnateurCode: opts.meta.ordonnateur_code,
      mandatNo: opts.mandatNo,
      mandatDate: opts.mandatDate,
      subject_ar: opts.subject_ar,
      subject_fr: opts.subject_fr,
      paymentMode_ar: opts.paymentMode_ar,
      paymentMode_fr: opts.paymentMode_fr,
      employeesLabel_ar: opts.employeesLabel_ar,
      employeesLabel_fr: opts.employeesLabel_fr,
      bankLabel_ar: group.bankLabel_ar,
      bankLabel_fr: group.bankLabel_fr,
      pack,
      subProgram_ar,
      subProgram_fr,
      pageNo: i + 1,
      pageCount,
      groupPageCount,
    }),
  );
  // Per-group global total: set on a group's last page only when that group
  // spans several pages (so for BANKS, each bank gets its own total if >1 page,
  // with no all-banks grand total; for CCP/TRESOR, the single group is the slice).
  let cursor = 0;
  for (const g of groups) {
    const count = Math.ceil(g.slips.length / TRESOR_AVIS_ROWS_PER_PAGE);
    if (count > 1) {
      const groupDocs = docs.slice(cursor, cursor + count);
      const last = groupDocs[groupDocs.length - 1]!;
      const grand = round2(groupDocs.reduce((a, d) => a + d.total, 0));
      last.grandTotal = grand;
      last.grandTotalWords_ar = amountInWords(grand, 'ar');
    }
    cursor += count;
  }
  return docs;
}

/** Standalone payroll menu — channel × corps; optional hawala increment per group. */
export function buildTresorAvisDocuments(opts: {
  slips: TresorAvisSlipInput[];
  year: number;
  month: number;
  org?: Partial<OrgHeader>;
  meta?: TresorMeta;
  printDate?: string;
  ordonnateurCode?: string;
  mandatStart?: string | number;
  mandatDate?: string;
  autoIncrementMandat?: boolean;
  treasurer_ar?: string;
  treasurer_fr?: string;
}): TresorAvisDocument[] {
  const org = { ...DEFAULT_ORG_HEADER, ...opts.org } as OrgHeader;
  const meta: TresorMeta = opts.meta ?? {
    ...DEFAULT_TRESOR_META,
    treasurer_ar: opts.treasurer_ar ?? DEFAULT_TRESOR_META.treasurer_ar,
    treasurer_fr: opts.treasurer_fr ?? DEFAULT_TRESOR_META.treasurer_fr,
    ordonnateur_code: opts.ordonnateurCode ?? DEFAULT_TRESOR_META.ordonnateur_code,
  };
  const printDate =
    opts.printDate ??
    new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  const mandatDate = opts.mandatDate ?? printDate;
  let next = Number.parseInt(String(opts.mandatStart ?? '1'), 10);
  if (!Number.isFinite(next) || next < 1) next = 1;
  const auto = opts.autoIncrementMandat !== false;

  const out: TresorAvisDocument[] = [];
  for (const kind of ['titulaire', 'contractuel'] as TresorAvisWorkerKind[]) {
    for (const channel of ['CCP', 'TRESOR', 'BANKS'] as TresorAvisChannel[]) {
      const group = opts.slips.filter((s) => {
        const kindOk = kind === 'contractuel' ? s.isContractuel : !s.isContractuel;
        return kindOk && paymentChannelOf(s.paymentMethodCode) === channel;
      });
      if (group.length === 0) continue;

      const mode = paymentMode(channel);
      const empAr =
        kind === 'contractuel'
          ? TRESOR_AVIS_AR.employeesContractuel
          : TRESOR_AVIS_AR.employeesTitulaire;
      const empFr =
        kind === 'contractuel'
          ? TRESOR_AVIS_FR.employeesContractuel
          : TRESOR_AVIS_FR.employeesTitulaire;
      const subject_ar = payrollSubjectAr(TRESOR_AVIS_AR.subjectPrefix, opts.month, opts.year);
      const subject_fr = payrollSubjectFr(TRESOR_AVIS_FR.subjectPrefix, opts.month, opts.year);
      const mandatNo = String(next);

      const pages = buildTresorAvisDocumentsForSlice({
        slips: group,
        year: opts.year,
        month: opts.month,
        org,
        meta,
        mandatNo,
        mandatDate,
        subject_ar,
        subject_fr,
        paymentMode_ar: mode.ar,
        paymentMode_fr: mode.fr,
        employeesLabel_ar: empAr,
        employeesLabel_fr: empFr,
        bankLabel_ar: mode.ar,
        bankLabel_fr: mode.fr,
        channel,
        workerKind: kind,
        printDate,
      });

      if (pages.length > 0) {
        out.push(...pages);
        if (auto) next += 1;
      }
    }
  }
  return out;
}
