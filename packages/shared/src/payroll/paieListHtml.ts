/**
 * HTML بيان الراتب — photo layout:
 * titles → same row: label/value lines | mid 2-col table | LOLF 3-col
 * then workers. No colors.
 */
import type { PaieListDocument } from './paieList';
import { PAIE_LIST_AR, PAIE_LIST_FR, paieListLabels } from './paieListFr3';
import type { DocumentLocale } from './decompteHtml';
import { AMOUNT_WORDS_CSS, amountWordsLineHtml } from './amountWordsLine';
import { pageGeometryCss, type PrintPageKind } from '../print/pageGeometry';
import { DEFAULT_TRESOR_META } from '../config/tresorSettings';
import { TRESOR_LARGE_PRINT_CSS, TRESOR_LARGE_PRINT_DESIGN } from './tresorLargePrint';
import {
  buildLolfClassificationRows,
  lolf3TableHtml,
  tresorIdentityRows,
  tresorRepublicHeaderHtml,
} from './tresorFormHeaderHtml';

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtDa(n: number): string {
  if (!Number.isFinite(n)) return '';
  return n.toLocaleString('fr-DZ', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function fmtDaOrBlank(n: number): string {
  if (!Number.isFinite(n)) return '';
  return fmtDa(n);
}

/** Article code under a column header (comptable ref). */
function codeLine(code: string): string {
  const c = code.trim();
  return c ? `<div class="code">${esc(c)}</div>` : '';
}

/**
 * Budget header codes: chapter/mid then detail
 * e.g. article `11110/11100` + chapter 11000 → `11000/11100` then `11110`.
 */
function budgetCodeLines(article: string, chapter: string): string {
  const raw = article.trim();
  if (!raw) return '';
  const [detail, mid] = raw.split('/');
  const parent = mid?.trim()
    ? `${chapter.trim()}/${mid.trim()}`
    : chapter.trim();
  const d = (detail ?? '').trim();
  if (parent && d) {
    return `<div class="code">${esc(parent)}</div><div class="code">${esc(d)}</div>`;
  }
  return codeLine(raw);
}

const COL_COUNT = 20;

function meta2Rows(
  doc: PaieListDocument,
  locale: DocumentLocale,
  L: ReturnType<typeof paieListLabels>,
): Array<[string, string]> {
  const fr = locale === 'fr';
  const employees = fr ? doc.employeesLabel_fr : doc.employeesLabel_ar;
  const bank = fr ? doc.bankLabel_fr : doc.bankLabel_ar;
  const rawMode = (fr ? doc.pack?.paymentMode_fr : doc.pack?.paymentMode_ar)?.trim();
  const isSpecificBank =
    bank &&
    bank !== PAIE_LIST_AR.recapAll &&
    bank !== PAIE_LIST_FR.recapAll;
  const paymentMode =
    rawMode && isSpecificBank && !rawMode.includes(bank)
      ? `${rawMode} - ${bank}`
      : rawMode || bank;
  const subject = fr ? doc.subject_fr : doc.subject_ar;
  const p = doc.pack;
  // سلك + طريقة الدفع live here only (subject is month-only — no duplicate).
  // «عدد حالات الدفع» = number of pages.
  const rows: Array<[string, string]> = [
    [L.ordonnateur, doc.ordonnateurCode],
    [L.fiscalYear, String(doc.year)],
    [L.mandatNo, p?.mandatNo ?? ''],
    [L.date, p?.mandatDate || doc.printDate],
    [L.employeesSection, employees],
    [L.subject, subject],
    [L.paymentMode, paymentMode],
    [L.paymentCount, String(doc.pageCount ?? 1)],
  ];
  return rows;
}

/** Fixed identity table (comptable / RIP / RIT / NIF) — same on every Trésor report. */
function mid2Rows(
  doc: PaieListDocument,
  locale: DocumentLocale,
): Array<[string, string]> {
  return tresorIdentityRows(doc.pack, locale);
}

function lolf3Rows(
  doc: PaieListDocument,
  locale: DocumentLocale,
  _L: ReturnType<typeof paieListLabels>,
): Array<[string, string, string]> {
  return buildLolfClassificationRows(doc.pack, locale);
}

function docPageHtml(
  doc: PaieListDocument,
  locale: DocumentLocale,
  pageBreak: boolean,
  _pageNo: number,
): string {
  const fr = locale === 'fr';
  const L = paieListLabels(locale);
  const words = fr ? doc.amountInWords_fr : doc.amountInWords_ar;
  const T = doc.totals;

  const artSalary =
    doc.pack?.articleSalary?.trim() || DEFAULT_TRESOR_META.article_salary;
  const artIndemnity =
    doc.pack?.articleIndemnity?.trim() || DEFAULT_TRESOR_META.article_indemnity;
  const artOther =
    doc.pack?.articleOther?.trim() || DEFAULT_TRESOR_META.article_other;
  /** الزيادات: chapter/article only (13000/13100) — no 13110 detail line. */
  const artIncreases = '13000/13100';
  const accSs =
    doc.pack?.accountSs?.trim() || DEFAULT_TRESOR_META.account_ss;
  const accMonthlyPrior =
    doc.pack?.accountMonthlyPrior?.trim() ||
    DEFAULT_TRESOR_META.account_monthly_prior;
  const accMonthlyCurrent =
    doc.pack?.accountMonthlyCurrent?.trim() ||
    DEFAULT_TRESOR_META.account_monthly_current;
  const accIrg =
    doc.pack?.accountIrg?.trim() || DEFAULT_TRESOR_META.account_irg;

  const metaLines = meta2Rows(doc, locale, L)
    .map(
      ([lab, val]) =>
        `<div class="kv"><span class="k">${esc(lab)} :</span> <span class="v">${esc(val)}</span></div>`,
    )
    .join('\n');

  const midRows = mid2Rows(doc, locale)
    .map(
      ([lab, val]) =>
        `<tr><td class="lab">${esc(lab)}</td><td>${esc(val)}</td></tr>`,
    )
    .join('\n');

  const lolfTable = lolf3TableHtml(lolf3Rows(doc, locale, L), locale);

  const recap = doc.variant === 'global';
  const colCount = recap ? 16 : COL_COUNT;
  const leadColspan = recap ? 2 : 6;
  // Columns before الخام: lead + net + monthly×2 + SS/other/IRG/COS
  const empColspan = recap ? 9 : 13;

  const rows = doc.rows
    .map((r) => {
      // Days only (≤2 digits) — keeps the last column narrow for الاسم و اللقب.
      // Global bank / CCP / Trésor pages have no day count and no day total.
      const dayCell =
        !recap && r.absenceDays > 0 ? esc(String(Math.round(r.absenceDays))) : '';
      const idCols = recap
        ? ''
        : `<td class="idx">${esc(r.indexNo)}</td>
      <td class="n deg">${esc(r.degree)}</td>
      <td class="st">${esc(r.familyStatus)}</td>
      <td class="acc">${esc(r.account)}</td>`;
      return `<tr${recap ? ' class="recap"' : ''}>
      <td class="n">${r.lineNo}</td>
      <td class="name">${esc(r.designation)}</td>
      ${idCols}
      <td class="num num-imp">${esc(fmtDa(r.net))}</td>
      <td class="num num-key">${esc(fmtDa(r.ss))}</td>
      <td class="num">${esc(fmtDaOrBlank(r.monthlyDedPriorYear))}</td>
      <td class="num">${esc(fmtDaOrBlank(r.monthlyDedCurrentYear))}</td>
      <td class="num">${esc(fmtDaOrBlank(r.otherDed))}</td>
      <td class="num num-key">${esc(fmtDa(r.irg))}</td>
      <td class="num">${esc(fmtDaOrBlank(r.oeuvreSocial))}</td>
      <td class="num num-imp">${esc(fmtDa(r.gross))}</td>
      <td class="num">${esc(fmtDaOrBlank(r.sp))}</td>
      <td class="num">${esc(fmtDaOrBlank(r.allowances))}</td>
      <td class="num">${esc(fmtDaOrBlank(r.increases))}</td>
      <td class="num">${esc(fmtDaOrBlank(r.salaireUnique))}</td>
      <td class="num">${esc(fmtDaOrBlank(r.af))}</td>
      <td class="day">${dayCell}</td>
    </tr>`;
    })
    .join('\n');

  return `<section class="page${pageBreak ? ' break' : ''}">
  <header class="hdr-text">
    ${tresorRepublicHeaderHtml(doc.org)}
    <div class="t1">${esc(L.title)}</div>
    <div class="t2">${esc(L.titleSub)}</div>
  </header>

  <div class="hdr-row">
    <div class="meta-kv">
      ${metaLines}
    </div>
    <table class="mid2">
      <tbody>${midRows}</tbody>
    </table>
    ${lolfTable}
  </div>

  <table class="body">
    <thead>
      <tr class="h1">
        <th rowspan="2">${esc(L.lineNo)}</th>
        <th rowspan="2">${esc(L.designation)}</th>
        ${
          recap
            ? ''
            : `<th rowspan="2" class="th-id">${esc(L.indexNo)}</th>
        <th rowspan="2" class="th-id">${esc(L.degree)}</th>
        <th rowspan="2" class="th-id">${esc(L.familyStatus)}</th>
        <th rowspan="2">${esc(L.accountNo)}</th>`
        }
        <th rowspan="2" class="th-imp">${esc(L.net)}</th>
        <th rowspan="2">${esc(L.ss)}${codeLine(accSs)}</th>
        <th colspan="2">${esc(L.monthlyDed)}</th>
        <th rowspan="2">${esc(L.otherDed)}${codeLine(artOther)}</th>
        <th rowspan="2">${esc(L.irg)}${codeLine(accIrg)}</th>
        <th rowspan="2">${esc(L.oeuvreSocial)}</th>
        <th rowspan="2" class="th-imp">${esc(L.gross)}</th>
        <th rowspan="2">${esc(L.salaries)}${budgetCodeLines(artSalary, '11000')}</th>
        <th rowspan="2">${esc(L.allowances)}${budgetCodeLines(artIndemnity, '12000')}</th>
        <th rowspan="2">${esc(L.increases)}${codeLine(artIncreases)}</th>
        <th colspan="2">${esc(L.socialEmployerGroup)}</th>
        <th rowspan="2" class="th-day">${esc(L.dayDed)}</th>
      </tr>
      <tr class="h2">
        <th>${esc(L.monthlyDedPriorYear)}${codeLine(accMonthlyPrior)}</th>
        <th>${esc(L.monthlyDedCurrentYear)}${codeLine(accMonthlyCurrent)}</th>
        <th>${esc(L.salaireUnique)}</th>
        <th>${esc(L.familyAllow)}</th>
      </tr>
    </thead>
    <tbody>
      ${rows || `<tr><td colspan="${colCount}" class="empty">—</td></tr>`}
      <tr class="tot">
        <td colspan="${leadColspan}">${esc(L.total)}</td>
        <td class="num num-imp">${esc(fmtDa(T.net))}</td>
        <td class="num num-key">${esc(fmtDa(T.ss))}</td>
        <td class="num">${esc(fmtDaOrBlank(T.monthlyDedPriorYear))}</td>
        <td class="num">${esc(fmtDaOrBlank(T.monthlyDedCurrentYear))}</td>
        <td class="num">${esc(fmtDaOrBlank(T.otherDed))}</td>
        <td class="num num-key">${esc(fmtDa(T.irg))}</td>
        <td class="num">${esc(fmtDaOrBlank(T.oeuvreSocial))}</td>
        <td class="num num-imp">${esc(fmtDa(T.gross))}</td>
        <td class="num">${esc(fmtDaOrBlank(T.sp))}</td>
        <td class="num">${esc(fmtDaOrBlank(T.allowances))}</td>
        <td class="num">${esc(fmtDaOrBlank(T.increases))}</td>
        <td class="num">${esc(fmtDaOrBlank(T.salaireUnique))}</td>
        <td class="num">${esc(fmtDaOrBlank(T.af))}</td>
        <td class="day"></td>
      </tr>
      <tr class="tot emp">
        <td colspan="${empColspan}">${esc(L.employerShare)}</td>
        <td class="num num-imp">${esc(fmtDa(T.employerSs))}</td>
        <td class="num"></td>
        <td class="num"></td>
        <td class="num"></td>
        <td class="num"></td>
        <td class="num"></td>
        <td class="num"></td>
      </tr>
    </tbody>
  </table>

  <footer class="foot">
    ${amountWordsLineHtml(L.amountInWordsPrefix, words, fr ? 'fr' : 'ar', esc)}
    ${
      doc.groupGross != null
        ? `<div class="grand-total-wrap"><div class="grand-total"><span class="gt-lab">${esc(L.grandTotal)} :</span> <strong class="gt-num">${esc(fmtDa(doc.groupGross))}</strong></div>
    ${amountWordsLineHtml(
      L.amountInWordsGlobalPrefix,
      (fr ? doc.groupAmountInWords_fr : doc.groupAmountInWords_ar) ?? '',
      fr ? 'fr' : 'ar',
      esc,
    )}</div>`
        : ''
    }
    <div class="sign">
      <div class="stamp" aria-hidden="true"></div>
    </div>
  </footer>
</section>`;
}

/** R1 body table: +2px text, bolder, key figures bigger, roomier total rows. */
const PAIE_LIST_LARGE_PRINT_CSS = `
table.body { font-size: calc(8.5pt + 2px); }
table.body th, table.body td { padding: 1.6mm 0.9mm; }
table.body td { font-weight: 600; }
table.body thead th { font-size: calc(8.5pt + 2px); font-weight: 700; padding: 1.4mm 0.9mm; line-height: 1.15; }
table.body thead th .code { font-size: calc(7pt + 2px); }
/* Name column: fixed minimum so names wrap on 2 lines max (rows stay short). */
td.name { font-weight: 700; font-size: calc(8.5pt + 6px); min-width: 44mm; width: auto; }
/* Days column: wider (width taken from the name column). */
th.th-day, td.day { width: 12mm; max-width: 13mm; min-width: 12mm; }
/* Page header: tighter vertical spacing. */
.hdr-text { line-height: 1.15; margin-bottom: 1.5mm; }
.hdr-row { margin-bottom: 2mm; }
.meta-kv, .hdr-row .meta-kv { line-height: 1.2; }
.meta-kv .kv { margin: 0; }
.hdr-row table.mid2 td, .hdr-row table.box2 td, .hdr-row table.lolf3 th, .hdr-row table.lolf3 td { padding: 0.7mm 2mm; line-height: 1.1; }
.hdr-text .t1, .hdr-text .t2 { margin-top: 0; }
/* Account number (20 digits): one line, big, gets the width taken from name/others. */
td.acc {
  font-size: calc(8.5pt + 5px);
  font-weight: 700;
  white-space: nowrap;
  letter-spacing: 0;
}
th.th-day, td.day { font-size: calc(7pt + 2px); }
td.day { font-size: calc(7pt + 4px); }
td.n { font-size: calc(8.5pt + 4px); }
/* Index / degree / family status: +1px (header and values). */
table.body thead th.th-id { font-size: calc(8.5pt + 3px); }
td.idx, td.deg, td.st { font-size: calc(8.5pt + 3px); }
/* Numbers: +1px over the previous large-print step. */
td.num { font-size: calc(8.5pt + 5px); }
td.num-key { font-size: calc(8.5pt + 5px); font-weight: 700; }
td.num-imp { font-size: calc(8.5pt + 7px); font-weight: 700; }
table.body thead th.th-imp { font-size: calc(8.5pt + 4px); font-weight: 700; }
table.body tr.tot td {
  padding: 2.8mm 0.9mm;
  font-size: calc(8.5pt + 6px);
  font-weight: 700;
  border-top: 2px solid #000;
}
table.body tr.tot td.num-imp { font-size: calc(8.5pt + 9px); }
table.body tr.tot.emp td { border-top: 1px solid #000; }
.foot { font-size: 11pt; margin-top: 3mm; }
.grand-total { margin-top: 2mm; font-size: 14pt; }
`.trim();

function paieListCss(paper: PrintPageKind): string {
  return `
${pageGeometryCss(paper, TRESOR_LARGE_PRINT_DESIGN)}
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: Arial, "Segoe UI", Tahoma, sans-serif;
  font-size: 9pt;
  color: #000;
  background: #fff;
}
.page { direction: rtl; }
/* Hidden for now (global recap page follows R1); keep markup in case needed later. */
.grand-total-wrap { display: none; }
.grand-total { margin-top: 2mm; font-weight: 700; font-size: 10pt; }
.grand-total .gt-num { font-variant-numeric: tabular-nums; }
.page.break { page-break-after: always; break-after: page; }
/* Keep each logical list page on one sheet when possible (avoids 2× PDF pages). */
@media print {
  .page {
    break-inside: avoid;
    page-break-inside: avoid;
  }
}
.lang-fr .page { direction: ltr; }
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
table.mid2,
table.lolf3 {
  flex: 0 0 auto;
  width: 78mm;
  border-collapse: collapse;
  font-size: 9pt;
  margin: 0;
}
table.mid2 {
  margin-inline: 8px;
}
table.lolf3 {
  width: 92mm;
}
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
table.body {
  width: 100%;
  border-collapse: collapse;
  font-size: 8.5pt;
  margin-top: 3mm;
}
table.body th,
table.body td {
  border: 1px solid #000;
  padding: 1.6mm 1.2mm;
  vertical-align: middle;
  background: transparent;
  color: #000;
}
table.body thead th {
  font-weight: 700;
  text-align: center;
  line-height: 1.25;
  padding: 1.8mm 1.2mm;
}
table.body thead th .code {
  display: block;
  font-family: Consolas, monospace;
  font-size: 7pt;
  font-weight: 700;
  margin-top: 1px;
}
thead { display: table-header-group; }
tfoot, .foot { break-inside: avoid; page-break-inside: avoid; }
td.num {
  text-align: center;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
td.num-imp,
th.th-imp {
  font-weight: 700;
}
td.num-key {
  font-weight: 600;
}
td.n, td.idx, td.st { text-align: center; }
td.name {
  text-align: right;
  min-width: 48mm;
  width: 14%;
  white-space: normal;
  word-break: break-word;
}
.lang-fr td.name { text-align: left; }
td.acc { font-family: Consolas, monospace; font-size: 7pt; text-align: center; }
th.th-day,
td.day {
  width: 8mm;
  max-width: 9mm;
  padding: 1mm 0.3mm !important;
  text-align: center;
  font-size: 7pt;
  line-height: 1.15;
  white-space: normal;
  word-break: break-word;
  font-variant-numeric: tabular-nums;
}
td.empty { text-align: center; }
tr.tot td { font-weight: 700; }
tr.recap td { font-weight: 700; }
.foot {
  display: grid;
  grid-template-columns: 2fr 1fr;
  gap: 12px;
  margin-top: 5mm;
  font-size: 10pt;
  font-weight: 700;
  direction: inherit;
}
${AMOUNT_WORDS_CSS}
.sign {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  text-align: start;
  direction: inherit;
}
.sign .place { text-align: start; }
.sign .stamp { min-width: 40mm; min-height: 18mm; }
${TRESOR_LARGE_PRINT_CSS}
${PAIE_LIST_LARGE_PRINT_CSS}
`;
}

export function buildPaieListHtml(
  docs: PaieListDocument[],
  locale: DocumentLocale = 'ar',
  paper: PrintPageKind = 'a3-landscape',
): string {
  if (docs.length === 0) return '';
  const pages = docs
    .map((d, i) => docPageHtml(d, locale, i < docs.length - 1, i + 1))
    .join('\n');
  const langClass = locale === 'fr' ? ' lang-fr' : '';
  return `<!DOCTYPE html>
<html lang="${locale}" dir="${locale === 'fr' ? 'ltr' : 'rtl'}">
<head>
<meta charset="utf-8"/>
<title>${locale === 'fr' ? 'Relevé de salaire' : 'بيان الراتب'}</title>
<style>${paieListCss(paper)}</style>
</head>
<body class="${langClass.trim()}">
${pages}
</body>
</html>`;
}
