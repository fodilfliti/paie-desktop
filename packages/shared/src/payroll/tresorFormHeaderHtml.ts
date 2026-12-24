/**
 * Shared Trésor form header — R1-style 3-zone layout for R4/R5/R6.
 * compact = A4 portrait (R4/R6): small tables, 3-row LOLF.
 * standard = A4 landscape (R5): full tables, 5-row LOLF.
 */
import type { OrgHeader } from '../config/orgHeader';
import {
  DEFAULT_TRESOR_META,
  lolfLabel,
  type TresorMeta,
} from '../config/tresorSettings';
import type { DocumentLocale } from './decompteHtml';
import { paieListLabels } from './paieListFr3';
function esc(s: string | undefined | null): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function stripLeadZeros(code: string | undefined): string {
  const s = (code ?? '').trim();
  if (!s) return '';
  const stripped = s.replace(/^0+/, '');
  return stripped || '0';
}

/** Pack meta for Trésor printed forms (R1/R4/R5/R6 header). */
export interface TresorFormPackMeta {
  mandatNo?: string;
  mandatDate?: string;
  treasurer_ar?: string;
  treasurer_fr?: string;
  subject_ar?: string;
  subject_fr?: string;
  paymentMode_ar?: string;
  paymentMode_fr?: string;
  program_portfolio?: string;
  program?: string;
  sub_program?: string;
  activity?: string;
  sub_activity?: string;
  /** Optional LOLF تسمية overrides (else DEFAULT_TRESOR_META). */
  program_portfolio_label_ar?: string;
  program_portfolio_label_fr?: string;
  program_label_ar?: string;
  program_label_fr?: string;
  sub_program_label_ar?: string;
  sub_program_label_fr?: string;
  activity_label_ar?: string;
  activity_label_fr?: string;
  sub_activity_label_ar?: string;
  sub_activity_label_fr?: string;
  compte_tresor?: string;
  rit?: string;
  nif?: string;
  show_rit?: boolean;
  show_nif?: boolean;
}

/**
 * LOLF header rows: [تسمية, رمز, تصنيف].
 * Uses meta codes + bilingual labels (Admin defaults), not org ministry/direction.
 */
export function buildLolfClassificationRows(
  meta: Partial<TresorMeta> | TresorFormPackMeta | null | undefined,
  locale: DocumentLocale,
  opts?: { compact?: boolean },
): Array<[string, string, string]> {
  const L = paieListLabels(locale);
  const m: TresorMeta = { ...DEFAULT_TRESOR_META, ...(meta as Partial<TresorMeta>) };
  const code = (raw: string | undefined) => stripLeadZeros(raw);
  const rows: Array<[string, string, string]> = [
    [lolfLabel(m, 'program_portfolio', locale), code(m.program_portfolio), L.portfolio],
    [lolfLabel(m, 'program', locale), code(m.program), L.program],
    [lolfLabel(m, 'sub_program', locale), code(m.sub_program), L.subProgram],
  ];
  if (!opts?.compact) {
    rows.push(
      [lolfLabel(m, 'activity', locale), code(m.activity), L.activity],
      [lolfLabel(m, 'sub_activity', locale), code(m.sub_activity), L.subActivity],
    );
  }
  return rows;
}

/**
 * Fixed identity table (comptable / RIP / RIT / NIF) — identical on every Trésor report.
 * No month, bank, payment mode, account or page-matrix rows (comptable request).
 */
export function tresorIdentityRows(
  meta: Partial<TresorMeta> | TresorFormPackMeta | null | undefined,
  locale: DocumentLocale,
): Array<[string, string]> {
  const L = paieListLabels(locale);
  const m = (meta ?? {}) as Partial<TresorMeta> & TresorFormPackMeta;
  const treasurer =
    locale === 'fr'
      ? (m.treasurer_fr ?? DEFAULT_TRESOR_META.treasurer_fr)
      : (m.treasurer_ar ?? DEFAULT_TRESOR_META.treasurer_ar);
  const rows: Array<[string, string]> = [
    [L.comptablePublic, (treasurer ?? '').trim()],
    [L.rip, (m.compte_tresor ?? DEFAULT_TRESOR_META.compte_tresor ?? '').trim()],
  ];
  if (m.show_rit !== false) {
    rows.push([L.rit, (m.rit ?? DEFAULT_TRESOR_META.rit ?? '').trim()]);
  }
  if (m.show_nif !== false) {
    rows.push([L.nif, (m.nif ?? DEFAULT_TRESOR_META.nif ?? '').trim()]);
  }
  return rows;
}

export function tresorIdentityBodyHtml(
  meta: Partial<TresorMeta> | TresorFormPackMeta | null | undefined,
  locale: DocumentLocale,
  escFn: (s: string) => string = esc,
): string {
  return tresorIdentityRows(meta, locale)
    .map(([lab, val]) => `<tr><td class="lab">${escFn(lab)}</td><td>${escFn(val)}</td></tr>`)
    .join('\n');
}

export type TresorFormHeaderMode = 'standard' | 'compact';

export interface TresorFormHeaderInput {
  title: string;
  titleSub: string;
  republic: string;
  org: OrgHeader;
  locale: DocumentLocale;
  year: number;
  month: number;
  printDate: string;
  ordonnateurCode: string;
  /** @deprecated Kept for callers; no longer appended to رمز الآمر بالصرف. */
  ordonnateurImputation?: string;
  employeesLabel: string;
  subject: string;
  paymentMode: string;
  paymentCount: string;
  bankLabel: string;
  pack: TresorFormPackMeta;
  pageNo?: number;
  headerMode?: TresorFormHeaderMode;
  /** Show عدد حالات الدفع even in compact mode (used by R4). */
  showPaymentCount?: boolean;
  /** When false, omit the middle meta table (R6: LOLF table only). */
  showMidTable?: boolean;
  /** سند الإيرادات — CNAS/COS account (middle table, رقم الحساب). */
  accountNo?: string;
}

/** Always AR + FR uppercase under it (official bilingual header). */
export function tresorRepublicHeaderHtml(
  org: Pick<OrgHeader, 'republic_ar' | 'republic_fr'>,
  escFn: (s: string) => string = esc,
): string {
  const ar = (org.republic_ar || '').trim();
  const frRaw = (org.republic_fr || '').trim();
  const fr = frRaw
    ? frRaw.toLocaleUpperCase('fr-FR')
    : 'RÉPUBLIQUE ALGÉRIENNE DÉMOCRATIQUE ET POPULAIRE';
  return `<div class="republic">${escFn(ar)}</div>
    <div class="republic-fr">${escFn(fr)}</div>`;
}

/**
 * LOLF 3-col table: التصنيف | الرمز | التسمية
 * `rows` are [name/libellé, code, classificationLabel].
 */
export function lolf3TableHtml(
  rows: Array<[string, string, string]>,
  locale: DocumentLocale,
  escFn: (s: string) => string = esc,
): string {
  const L = paieListLabels(locale);
  const body = rows
    .map(
      ([name, code, cls]) =>
        `<tr><td>${escFn(cls)}</td><td class="c">${escFn(code)}</td><td>${escFn(name)}</td></tr>`,
    )
    .join('\n');
  return `<table class="lolf3">
      <thead>
        <tr>
          <th>${escFn(L.lolfActivity)}</th>
          <th>${escFn(L.lolfCode)}</th>
          <th>${escFn(L.lolfName)}</th>
        </tr>
      </thead>
      <tbody>${body}</tbody>
    </table>`;
}

export const TRESOR_FORM_HEADER_CSS = `
.hdr-text {
  text-align: center;
  line-height: 1.4;
  margin-bottom: 3mm;
}
.hdr-text .republic { font-weight: 700; font-size: calc(11pt + 4px); }
.hdr-text .republic-fr { font-weight: 700; font-size: calc(9pt + 4px); margin-top: 1px; letter-spacing: 0.02em; }
.hdr-text .t1 { font-size: 14pt; font-weight: 700; margin-top: 2px; }
.hdr-text .t2 { font-size: 9.5pt; margin-top: 1px; }
.hdr-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 14px;
  margin-bottom: 4mm;
}
.meta-kv {
  flex: 1 1 0;
  min-width: 0;
  font-size: 11.25pt;
  line-height: 1.5;
  padding: 1px 2px;
}
.meta-kv .kv { margin: 0 0 2px; }
.meta-kv .k { font-weight: 700; }
.meta-kv .v { font-weight: 600; }
.meta-kv .imp { display: block; font-family: Consolas, monospace; font-size: 10pt; font-weight: 600; }
table.mid2,
table.lolf3 {
  flex: 0 0 auto;
  width: 98mm;
  border-collapse: collapse;
  font-size: 11.25pt;
  margin: 0;
}
table.mid2 { margin-inline: 8px; }
table.lolf3 { width: 115mm; }
table.mid2 td,
table.lolf3 th,
table.lolf3 td {
  border: 1px solid #000;
  padding: 2.2mm 2.5mm;
  vertical-align: middle;
  background: transparent;
  color: #000;
}
table.mid2 td.lab {
  font-weight: 700;
  width: 48%;
  white-space: nowrap;
}
/* Identity values (comptable / RIP / RIT / NIF) — semi-bold so they are easy to read. */
table.mid2 td:not(.lab) {
  font-weight: 600;
}
table.lolf3 th {
  font-weight: 700;
  text-align: center;
}
table.lolf3 .c {
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.hdr-compact .hdr-text {
  margin-bottom: 1.5mm;
  line-height: 1.25;
}
.hdr-compact .hdr-text .republic { font-size: calc(10pt + 4px); }
.hdr-compact .hdr-text .republic-fr { font-size: calc(8pt + 4px); }
.hdr-compact .hdr-text .t1 { font-size: 12pt; margin-top: 1px; }
.hdr-compact .hdr-text .t2 { font-size: 8.5pt; }
.hdr-compact .hdr-row {
  gap: 6px;
  margin-bottom: 2mm;
}
.hdr-compact .meta-kv {
  font-size: 9.6pt;
  line-height: 1.3;
}
.hdr-compact .meta-kv .kv { margin: 0 0 1px; }
.hdr-compact .meta-kv .imp { font-size: 8.4pt; }
/* Slightly smaller mid/LOLF tables so the 3-zone header fits A4 without crowding. */
.hdr-compact table.mid2,
.hdr-compact table.lolf3 {
  width: 66mm;
  font-size: 8.2pt;
}
.hdr-compact table.lolf3 { width: 52mm; }
.hdr-compact table.mid2 { margin-inline: 3px; }
.hdr-compact table.mid2 td,
.hdr-compact table.lolf3 th,
.hdr-compact table.lolf3 td {
  padding: 0.9mm 1.2mm;
}
.hdr-compact table.mid2 td.lab { white-space: normal; }
`.trim();

/**
 * سند body meta: رقم الحساب | الشهر | رقم الورقة
 * Real &lt;table&gt; + border-collapse so every corner closes (unlike the old
 * grid with border-left:none which left open corners).
 */
export const SANAD_ACCOUNT_META_CSS = `
table.acc-meta {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
  margin: 4mm 0 0;
  font-size: 11pt;
  font-weight: 700;
}
table.acc-meta th,
table.acc-meta td {
  border: 1px solid #000;
  padding: 5mm 3mm;
  text-align: center;
  vertical-align: middle;
}
table.acc-meta th {
  background: transparent;
  font-size: 10.5pt;
}
table.acc-meta col.acc { width: 42%; }
table.acc-meta col.mo { width: 36%; }
table.acc-meta col.sh { width: 22%; }
table.acc-meta td.val {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  min-height: 10mm;
}
`.trim();

export function buildSanadAccountMetaTableHtml(opts: {
  accountLabel: string;
  monthLabel: string;
  sheetLabel: string;
  accountNo: string;
  period: string;
  sheetNo?: string;
  escFn?: (s: string) => string;
}): string {
  const e = opts.escFn ?? esc;
  const sheet = (opts.sheetNo ?? '').trim();
  return `<table class="acc-meta">
  <colgroup>
    <col class="acc"/><col class="mo"/><col class="sh"/>
  </colgroup>
  <thead>
    <tr>
      <th>${e(opts.accountLabel)}</th>
      <th>${e(opts.monthLabel)}</th>
      <th>${e(opts.sheetLabel)}</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td class="val">${e(opts.accountNo)}</td>
      <td class="val">${e(opts.period.trim())}</td>
      <td class="val">${e(sheet)}</td>
    </tr>
  </tbody>
</table>`;
}

export function buildTresorFormHeaderHtml(input: TresorFormHeaderInput): string {
  const compact = input.headerMode === 'compact';
  const showMidTable = input.showMidTable !== false;
  const L = paieListLabels(input.locale);
  const p = input.pack;
  const metaRows: Array<[string, string]> = [
    [L.ordonnateur, input.ordonnateurCode],
    [L.fiscalYear, String(input.year)],
    [L.mandatNo, p.mandatNo ?? ''],
    [L.date, p.mandatDate || input.printDate],
  ];
  if (input.employeesLabel.trim()) {
    metaRows.push([L.employeesSection, input.employeesLabel]);
  }
  metaRows.push([L.subject, input.subject]);
  metaRows.push([L.paymentMode, input.paymentMode]);
  if ((!compact || input.showPaymentCount) && input.paymentCount.trim()) {
    metaRows.push([L.paymentCount, input.paymentCount]);
  }

  const lolfRows = buildLolfClassificationRows(p, input.locale, { compact });

  const metaLines = metaRows
    .map(
      ([lab, val]) =>
        `<div class="kv"><span class="k">${esc(lab)} :</span> <span class="v">${esc(val)}</span></div>`,
    )
    .join('\n');

  const midTable = showMidTable ? tresorIdentityBodyHtml(p, input.locale) : '';

  const titleBlock = [
    tresorRepublicHeaderHtml(input.org),
    input.title.trim()
      ? `<div class="t1">${esc(input.title)}</div>`
      : '',
    input.titleSub.trim()
      ? `<div class="t2">${esc(input.titleSub)}</div>`
      : '',
  ]
    .filter(Boolean)
    .join('\n    ');

  const wrapClass = compact ? 'hdr-compact' : '';

  return `<div class="${wrapClass}">
  <header class="hdr-text">
    ${titleBlock}
  </header>
  <div class="hdr-row">
    <div class="meta-kv">${metaLines}</div>
    ${showMidTable ? `<table class="mid2"><tbody>${midTable}</tbody></table>` : ''}
    ${lolf3TableHtml(lolfRows, input.locale)}
  </div>
</div>`;
}

/**
 * Compact A4 header for سند الإيرادات family (CNAS / COS / 25%).
 * Same layout as R4/R6 — replaces the old first meta-table + stacked org text.
 */
export function buildSanadFormHeaderHtml(opts: {
  title: string;
  titleSub?: string;
  org: OrgHeader;
  locale: DocumentLocale;
  year: number;
  month: number;
  printDate: string;
  ordonnateurCode: string;
  employeesLabel: string;
  subject: string;
  paymentMode: string;
  bankLabel?: string;
  /** CNAS/COS beneficiary account → middle table (رقم الحساب). */
  accountNo?: string;
  mandatNo?: string;
  mandatDate?: string;
  meta?: {
    treasurer_ar: string;
    treasurer_fr: string;
    compte_tresor: string;
    rit: string;
    nif: string;
    show_rit?: boolean;
    show_nif?: boolean;
    program_portfolio: string;
    program: string;
    sub_program: string;
    activity: string;
    sub_activity: string;
  };
  pageNo?: number;
}): string {
  const meta = opts.meta ?? DEFAULT_TRESOR_META;
  return buildTresorFormHeaderHtml({
    title: opts.title,
    titleSub: opts.titleSub ?? '',
    republic: opts.org.republic_ar,
    org: opts.org,
    locale: opts.locale,
    year: opts.year,
    month: opts.month,
    printDate: opts.printDate,
    ordonnateurCode: opts.ordonnateurCode,
    employeesLabel: opts.employeesLabel,
    subject: opts.subject,
    paymentMode: opts.paymentMode,
    paymentCount: '',
    bankLabel: (opts.bankLabel ?? opts.paymentMode).trim(),
    accountNo: opts.accountNo,
    pack: tresorFormPackFromMeta(meta, {
      mandatNo: opts.mandatNo ?? '',
      mandatDate: opts.mandatDate || opts.printDate,
      subject_ar: opts.subject,
      subject_fr: opts.subject,
      paymentMode_ar: opts.paymentMode,
      paymentMode_fr: opts.paymentMode,
    }),
    pageNo: opts.pageNo,
    headerMode: 'compact',
  });
}

/** Build pack meta from TrésorMeta + runtime mandat fields. */
export function tresorFormPackFromMeta(
  meta: TresorMeta | {
    treasurer_ar: string;
    treasurer_fr: string;
    compte_tresor: string;
    rit: string;
    nif: string;
    show_rit?: boolean;
    show_nif?: boolean;
    program_portfolio: string;
    program: string;
    sub_program: string;
    activity: string;
    sub_activity: string;
    program_portfolio_label_ar?: string;
    program_portfolio_label_fr?: string;
    program_label_ar?: string;
    program_label_fr?: string;
    sub_program_label_ar?: string;
    sub_program_label_fr?: string;
    activity_label_ar?: string;
    activity_label_fr?: string;
    sub_activity_label_ar?: string;
    sub_activity_label_fr?: string;
  },
  runtime: {
    mandatNo: string;
    mandatDate: string;
    subject_ar: string;
    subject_fr: string;
    paymentMode_ar: string;
    paymentMode_fr: string;
  },
): TresorFormPackMeta {
  const d = DEFAULT_TRESOR_META;
  return {
    mandatNo: runtime.mandatNo,
    mandatDate: runtime.mandatDate,
    treasurer_ar: meta.treasurer_ar,
    treasurer_fr: meta.treasurer_fr,
    subject_ar: runtime.subject_ar,
    subject_fr: runtime.subject_fr,
    paymentMode_ar: runtime.paymentMode_ar,
    paymentMode_fr: runtime.paymentMode_fr,
    program_portfolio: meta.program_portfolio,
    program: meta.program,
    sub_program: meta.sub_program,
    activity: meta.activity,
    sub_activity: meta.sub_activity,
    program_portfolio_label_ar:
      meta.program_portfolio_label_ar ?? d.program_portfolio_label_ar,
    program_portfolio_label_fr:
      meta.program_portfolio_label_fr ?? d.program_portfolio_label_fr,
    program_label_ar: meta.program_label_ar ?? d.program_label_ar,
    program_label_fr: meta.program_label_fr ?? d.program_label_fr,
    sub_program_label_ar: meta.sub_program_label_ar ?? d.sub_program_label_ar,
    sub_program_label_fr: meta.sub_program_label_fr ?? d.sub_program_label_fr,
    activity_label_ar: meta.activity_label_ar ?? d.activity_label_ar,
    activity_label_fr: meta.activity_label_fr ?? d.activity_label_fr,
    sub_activity_label_ar: meta.sub_activity_label_ar ?? d.sub_activity_label_ar,
    sub_activity_label_fr: meta.sub_activity_label_fr ?? d.sub_activity_label_fr,
    compte_tresor: meta.compte_tresor,
    rit: meta.rit,
    nif: meta.nif,
    show_rit: meta.show_rit ?? true,
    show_nif: meta.show_nif ?? true,
  };
}
