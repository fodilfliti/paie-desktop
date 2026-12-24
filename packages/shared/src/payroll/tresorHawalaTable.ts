/**
 * 7th dossier group — جدول الحوالات (bordereau of the month).
 * One block per non-empty slice (مرسم/متعاقد × CCP|TRESOR|BANKS); always global,
 * not filtered by the R1–R6 slice checkboxes.
 * Same R1/T1 articles: 11x10 SP, 12x10 العلاوات (primes−poste),
 * 13100 الزيادات (poste, 13000/13100), 15110 AF+maj, 15130 أجر وحيد.
 */
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';
import {
  DEFAULT_TRESOR_META,
  tresorPayArticlesForKind,
  type TresorMeta,
} from '../config/tresorSettings';
import type { PaymentChannel } from './paymentChannel';
import type { TresorWorkerKind } from './tresorSlices';
import { paymentModeLabel } from './tresorSlices';
import { payrollMonthNameAr, payrollMonthNameFr } from './payrollMonthNames';
import type { TresorRecapSlipInput } from './tresorMandatRecap';

export interface TresorHawalaTableLine {
  classCode: string;
  articleCode: string;
  amount: number;
}

export interface TresorHawalaTableRow {
  mandatNo: string;
  accountLabel_ar: string;
  accountLabel_fr: string;
  subProgram: string;
  workerKind: TresorWorkerKind;
  channel: PaymentChannel;
  lines: TresorHawalaTableLine[];
  total: number;
}

export interface TresorHawalaTableSliceInput {
  workerKind: TresorWorkerKind;
  channel: PaymentChannel;
  mandatNo: string;
  slips: TresorRecapSlipInput[];
}

/** حوالة 14100 (CNAS 25%) shown as the last row of جدول الحوالات. */
export interface TresorHawalaTableCnas14100Input {
  mandatNo: string;
  amount: number;
  /** Article code, e.g. 14100/14000 (chapter = first 2 digits + 000). */
  article: string;
}

export interface TresorHawalaTableDocument {
  year: number;
  month: number;
  tableDate: string;
  ordonnateurCode: string;
  tableNo: string;
  accountant_ar: string;
  accountant_fr: string;
  org: OrgHeader;
  meta: TresorMeta;
  subject_ar: string;
  subject_fr: string;
  rows: TresorHawalaTableRow[];
  grandTotal: number;
}

function round2(n: number): number {
  const x = Number(n);
  if (!Number.isFinite(x)) return 0;
  return Math.round(x * 100) / 100;
}

function padDigits(raw: string | undefined, width: number): string {
  const d = String(raw ?? '').replace(/\D/g, '');
  return d.padStart(width, '0').slice(-width);
}

function primaryArticle(raw: string | undefined): string {
  const first = (raw ?? '').split('/')[0]?.trim() ?? '';
  return first.replace(/\D/g, '') || first;
}

/** 11110 → 11000, 15130 → 15000 */
export function articleClassCode(article: string): string {
  const d = article.replace(/\D/g, '');
  if (d.length < 2) return d;
  return `${d.slice(0, 2)}000`;
}

/** LOLF chain on the photo: 005019022013000013 */
export function formatHawalaTableNo(meta: TresorMeta): string {
  return [
    padDigits(meta.program_portfolio, 3),
    padDigits(meta.program, 3),
    padDigits(meta.sub_program, 2),
    padDigits(meta.activity, 4),
    padDigits(meta.sub_activity, 6),
  ].join('');
}

function accountLabels(channel: PaymentChannel): { ar: string; fr: string } {
  if (channel === 'CCP') return { ar: 'الحساب الجاري البريدي', fr: 'CCP' };
  if (channel === 'TRESOR') return { ar: 'الخزينة العمومية', fr: 'Trésor' };
  return { ar: 'التحويل البنكي', fr: 'Bancaire' };
}

function sliceSums(slips: TresorRecapSlipInput[]): {
  salary: number;
  indemnity: number;
  poste: number;
  family: number;
  salaireUnique: number;
} {
  let salary = 0;
  let indemnity = 0;
  let poste = 0;
  let family = 0;
  let salaireUnique = 0;
  for (const s of slips) {
    const c = s.calc;
    const sp = c.salairePrincipal ?? 0;
    const primePoste = c.primePoste ?? 0;
    const primes = c.totalPrimes ?? 0;
    salary += sp;
    indemnity += Math.max(0, round2(primes - primePoste));
    poste += primePoste;
    family += round2((c.af ?? 0) + (c.majoration ?? 0));
    salaireUnique += c.salaireUnique ?? 0;
  }
  return {
    salary: round2(salary),
    indemnity: round2(indemnity),
    poste: round2(poste),
    family: round2(family),
    salaireUnique: round2(salaireUnique),
  };
}

function line(article: string, amount: number): TresorHawalaTableLine {
  return {
    classCode: articleClassCode(article),
    articleCode: article,
    amount: round2(amount),
  };
}

export function buildTresorHawalaTableDocument(opts: {
  slices: TresorHawalaTableSliceInput[];
  year: number;
  month: number;
  tableDate: string;
  org?: OrgHeader;
  meta?: TresorMeta;
  /** Optional 006-style row for the group-7 CNAS 14100 hawala (added last, counted in grand total). */
  cnas14100?: TresorHawalaTableCnas14100Input | null;
}): TresorHawalaTableDocument | null {
  const filled = opts.slices.filter((s) => s.slips.length > 0);
  if (filled.length === 0 && !opts.cnas14100) return null;

  const org = opts.org ?? DEFAULT_ORG_HEADER;
  const meta = opts.meta ?? DEFAULT_TRESOR_META;
  const subProgram = String(parseInt(padDigits(meta.sub_program, 2), 10) || 0);

  const rows: TresorHawalaTableRow[] = [];
  for (const slice of filled) {
    const arts = tresorPayArticlesForKind(meta, slice.workerKind);
    const sums = sliceSums(slice.slips);
    const salaryArt = primaryArticle(arts.article_salary);
    const indemnityArt = primaryArticle(arts.article_indemnity);
    const posteArt = '13100';
    const familyArt = primaryArticle(meta.article_family) || '15110';
    const otherArt = primaryArticle(meta.article_other) || '15130';
    const lines = [
      line(salaryArt, sums.salary),
      line(indemnityArt, sums.indemnity),
      line(posteArt, sums.poste),
      line(familyArt, sums.family),
      line(otherArt, sums.salaireUnique),
    ];
    const total = round2(lines.reduce((s, l) => s + l.amount, 0));
    const acc = accountLabels(slice.channel);
    rows.push({
      mandatNo: String(slice.mandatNo).replace(/\D/g, '').padStart(3, '0').slice(-3),
      accountLabel_ar: acc.ar,
      accountLabel_fr: acc.fr,
      subProgram,
      workerKind: slice.workerKind,
      channel: slice.channel,
      lines,
      total,
    });
  }

  if (opts.cnas14100 && opts.cnas14100.amount > 0) {
    const cnas = opts.cnas14100;
    const amount = round2(cnas.amount);
    const acc14100 = accountLabels('TRESOR');
    rows.push({
      mandatNo: String(cnas.mandatNo).replace(/\D/g, '').padStart(3, '0').slice(-3),
      accountLabel_ar: acc14100.ar,
      accountLabel_fr: acc14100.fr,
      subProgram,
      workerKind: filled[0]?.workerKind ?? 'titulaire',
      channel: 'TRESOR',
      lines: [
        {
          classCode: articleClassCode(primaryArticle(cnas.article)),
          articleCode: primaryArticle(cnas.article),
          amount,
        },
      ],
      total: amount,
    });
  }

  const grandTotal = round2(rows.reduce((s, r) => s + r.total, 0));
  const monthAr = payrollMonthNameAr(opts.month);
  const monthFr = payrollMonthNameFr(opts.month);

  return {
    year: opts.year,
    month: opts.month,
    tableDate: opts.tableDate,
    ordonnateurCode: meta.ordonnateur_code,
    tableNo: formatHawalaTableNo(meta),
    accountant_ar: meta.treasurer_ar,
    accountant_fr: meta.treasurer_fr,
    org,
    meta,
    subject_ar: `مرتب شهر ${monthAr} ${opts.year}`,
    subject_fr: `Salaire du mois ${monthFr} ${opts.year}`,
    rows,
    grandTotal,
  };
}

export function hawalaTableAccountHint(
  channel: PaymentChannel,
  locale: 'ar' | 'fr',
): string {
  return paymentModeLabel(channel, locale);
}
