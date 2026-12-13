/**
 * Shared Trésor form header — R1-style 3-zone layout for R4/R5/R6.
 * compact = A4 portrait (R4/R6): small tables, 3-row LOLF.
 * standard = A4 landscape (R5): full tables, 5-row LOLF.
 */
import type { OrgHeader } from '../config/orgHeader';
import { DEFAULT_TRESOR_META } from '../config/tresorSettings';
import type { DocumentLocale } from './decompteHtml';
import { paieListLabels } from './paieListFr3';
import { payrollMonthNameAr, payrollMonthNameFr } from './payrollMonthNames';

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
  compte_tresor?: string;
  rit?: string;
  nif?: string;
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
  /** When false, omit the middle meta table (R6: LOLF table only). */
  showMidTable?: boolean;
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
  font-size: 9pt;
  line-height: 1.5;
  padding: 1px 2px;
}
.meta-kv .kv { margin: 0 0 2px; }
.meta-kv .k { font-weight: 700; }
.meta-kv .v { font-weight: 600; }
.meta-kv .imp { display: block; font-family: Consolas, monospace; font-size: 8pt; font-weight: 600; }
table.mid2,
table.lolf3 {
  flex: 0 0 auto;
  width: 78mm;
  border-collapse: collapse;
  font-size: 9pt;
  margin: 0;
}
table.mid2 { margin-inline: 8px; }
table.lolf3 { width: 92mm; }
table.mid2 td,
table.lolf3 th,
table.lolf3 td {
  border: 1px solid #000;
  padding: 1.8mm 2mm;
  vertical-align: middle;
  background: transparent;
  color: #000;
}
table.mid2 td.lab {
  font-weight: 700;
  width: 48%;
  white-space: nowrap;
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
  font-size: 8pt;
  line-height: 1.3;
}
.hdr-compact .meta-kv .kv { margin: 0 0 1px; }
.hdr-compact .meta-kv .imp { font-size: 7pt; }
.hdr-compact table.mid2,
.hdr-compact table.lolf3 {
  width: 65mm;
  font-size: 7.5pt;
}
.hdr-compact table.lolf3 { width: 78mm; }
.hdr-compact table.mid2 { margin-inline: 4px; }
.hdr-compact table.mid2 td,
.hdr-compact table.lolf3 th,
.hdr-compact table.lolf3 td {
  padding: 1mm 1.2mm;
}
`.trim();

export function buildTresorFormHeaderHtml(input: TresorFormHeaderInput): string {
  const compact = input.headerMode === 'compact';
  const showMidTable = input.showMidTable !== false;
  const L = paieListLabels(input.locale);
  const p = input.pack;
  const pageNo = input.pageNo ?? 1;
  const treasurerVal =
    input.locale === 'fr'
      ? (p.treasurer_fr ?? DEFAULT_TRESOR_META.treasurer_fr)
      : (p.treasurer_ar ?? DEFAULT_TRESOR_META.treasurer_ar);
  const compte = (p.compte_tresor ?? DEFAULT_TRESOR_META.compte_tresor).trim();
  const rit = (p.rit ?? DEFAULT_TRESOR_META.rit).trim();
  const nif = (p.nif ?? DEFAULT_TRESOR_META.nif ?? '').trim();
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
  if (!compact && input.paymentCount.trim()) {
    metaRows.push([L.paymentCount, input.paymentCount]);
  }

  const monthLabel = input.locale === 'fr'
    ? payrollMonthNameFr(input.month)
    : payrollMonthNameAr(input.month);
  const midRows: Array<[string, string]> = compact
    ? [
        [L.monthOf, monthLabel],
        [L.bankInstitution, input.bankLabel],
        [L.comptablePublic, treasurerVal],
        [L.rip, compte],
      ]
    : [
        [L.monthOf, monthLabel],
        [L.bankInstitution, input.bankLabel],
        [L.comptablePublic, treasurerVal],
        [L.rip, compte],
        [L.rit, rit],
        [L.nif, nif],
        [L.matrix, String(pageNo)],
      ];

  const ministry =
    input.locale === 'fr' ? input.org.ministry_fr : input.org.ministry_ar;
  const direction =
    input.locale === 'fr' ? input.org.direction_fr : input.org.direction_ar;
  const office =
    input.locale === 'fr' ? input.org.office_fr : input.org.office_ar;

  const lolfRows: Array<[string, string, string]> = [
    [
      ministry,
      stripLeadZeros(p.program_portfolio ?? DEFAULT_TRESOR_META.program_portfolio),
      L.portfolio,
    ],
    [
      direction,
      stripLeadZeros(p.program ?? DEFAULT_TRESOR_META.program),
      L.program,
    ],
    [
      office,
      stripLeadZeros(p.sub_program ?? DEFAULT_TRESOR_META.sub_program),
      L.subProgram,
    ],
  ];
  if (!compact) {
    lolfRows.push(
      [
        '',
        stripLeadZeros(p.activity ?? DEFAULT_TRESOR_META.activity),
        L.activity,
      ],
      [
        '',
        stripLeadZeros(p.sub_activity ?? DEFAULT_TRESOR_META.sub_activity),
        L.subActivity,
      ],
    );
  }

  const metaLines = metaRows
    .map(
      ([lab, val]) =>
        `<div class="kv"><span class="k">${esc(lab)} :</span> <span class="v">${esc(val)}</span></div>`,
    )
    .join('\n');

  const midTable = showMidTable
    ? midRows
        .map(
          ([lab, val]) =>
            `<tr><td class="lab">${esc(lab)}</td><td>${esc(val)}</td></tr>`,
        )
        .join('\n')
    : '';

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

/** Build pack meta from TrésorMeta + runtime mandat fields. */
export function tresorFormPackFromMeta(
  meta: {
    treasurer_ar: string;
    treasurer_fr: string;
    compte_tresor: string;
    rit: string;
    nif: string;
    program_portfolio: string;
    program: string;
    sub_program: string;
    activity: string;
    sub_activity: string;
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
    compte_tresor: meta.compte_tresor,
    rit: meta.rit,
    nif: meta.nif,
  };
}
