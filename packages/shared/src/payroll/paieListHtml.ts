/**
 * HTML بيان الراتب — photo layout:
 * titles → same row: label/value lines | mid 2-col table | LOLF 3-col
 * then workers. No colors.
 */
import type { PaieListDocument } from './paieList';
import { paieListLabels } from './paieListFr3';
import type { DocumentLocale } from './decompteHtml';
import { AMOUNT_WORDS_CSS, amountWordsLineHtml } from './amountWordsLine';
import { pageGeometryCss } from '../print/pageGeometry';
import { DEFAULT_TRESOR_META } from '../config/tresorSettings';
import { payrollMonthNameAr, payrollMonthNameFr } from './payrollMonthNames';
import {
  lolf3TableHtml,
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

function stripLeadZeros(code: string | undefined): string {
  const s = (code ?? '').trim();
  if (!s) return '';
  const stripped = s.replace(/^0+/, '');
  return stripped || '0';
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
  const paymentMode =
    (fr ? doc.pack?.paymentMode_fr : doc.pack?.paymentMode_ar)?.trim() || bank;
  const subject = fr ? doc.subject_fr : doc.subject_ar;
  const p = doc.pack;
  const rows: Array<[string, string]> = [
    [L.ordonnateur, doc.ordonnateurCode],
    [L.fiscalYear, String(doc.year)],
    [L.mandatNo, p?.mandatNo ?? ''],
    [L.date, p?.mandatDate || doc.printDate],
    [L.employeesSection, employees],
    [L.subject, subject],
    [L.paymentMode, paymentMode],
    [L.paymentCount, String(doc.headcount)],
  ];
  return rows;
}

/** Compact middle table — keeps header short on the page. */
function mid2Rows(
  doc: PaieListDocument,
  locale: DocumentLocale,
  L: ReturnType<typeof paieListLabels>,
  pageNo: number,
): Array<[string, string]> {
  const fr = locale === 'fr';
  const bank = fr ? doc.bankLabel_fr : doc.bankLabel_ar;
  const treasurerVal = (fr ? doc.pack?.treasurer_fr : doc.pack?.treasurer_ar) ?? '';
  const p = doc.pack;
  const compte = (p?.compte_tresor ?? DEFAULT_TRESOR_META.compte_tresor).trim();
  const rit = (p?.rit ?? DEFAULT_TRESOR_META.rit).trim();
  return [
    [L.monthOf, locale === 'fr' ? payrollMonthNameFr(doc.month) : payrollMonthNameAr(doc.month)],
    [L.bankInstitution, bank],
    [L.comptablePublic, treasurerVal],
    [L.rip, compte],
    [L.rit, rit],
    [L.nif, (p?.nif ?? DEFAULT_TRESOR_META.nif ?? '').trim()],
    [L.matrix, String(pageNo)],
  ];
}

function lolf3Rows(
  doc: PaieListDocument,
  locale: DocumentLocale,
  L: ReturnType<typeof paieListLabels>,
): Array<[string, string, string]> {
  const fr = locale === 'fr';
  const ministry = fr ? doc.org.ministry_fr : doc.org.ministry_ar;
  const direction = fr ? doc.org.direction_fr : doc.org.direction_ar;
  const office = fr ? doc.org.office_fr : doc.org.office_ar;
  const p = doc.pack;
  return [
    [
      ministry,
      stripLeadZeros(p?.program_portfolio ?? DEFAULT_TRESOR_META.program_portfolio),
      L.portfolio,
    ],
    [
      direction,
      stripLeadZeros(p?.program ?? DEFAULT_TRESOR_META.program),
      L.program,
    ],
    [
      office,
      stripLeadZeros(p?.sub_program ?? DEFAULT_TRESOR_META.sub_program),
      L.subProgram,
    ],
    [
      '',
      stripLeadZeros(p?.activity ?? DEFAULT_TRESOR_META.activity),
      L.activity,
    ],
    [
      '',
      stripLeadZeros(p?.sub_activity ?? DEFAULT_TRESOR_META.sub_activity),
      L.subActivity,
    ],
  ];
}

function docPageHtml(
  doc: PaieListDocument,
  locale: DocumentLocale,
  pageBreak: boolean,
  pageNo: number,
): string {
  const fr = locale === 'fr';
  const L = paieListLabels(locale);
  const place = fr ? doc.org.place_fr : doc.org.place_ar;
  const words = fr ? doc.amountInWords_fr : doc.amountInWords_ar;
  const T = doc.totals;

  const artSalary =
    doc.pack?.articleSalary?.trim() || DEFAULT_TRESOR_META.article_salary;
  const artIndemnity =
    doc.pack?.articleIndemnity?.trim() || DEFAULT_TRESOR_META.article_indemnity;
  const artOther =
    doc.pack?.articleOther?.trim() || DEFAULT_TRESOR_META.article_other;
  const artIncreases = '13110/13100';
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

  const midRows = mid2Rows(doc, locale, L, pageNo)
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
      const dayCell =
        r.dayDed > 0 || r.absenceDays > 0
          ? `${esc(fmtDa(r.dayDed))}${
              r.absenceDays
                ? `<div class="days">${esc(String(r.absenceDays))} ${esc(L.dayDedHint)}</div>`
                : ''
            }`
          : '';
      const idCols = recap
        ? ''
        : `<td class="idx">${esc(r.indexNo)}</td>
      <td class="n">${esc(r.degree)}</td>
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
      <td class="num day">${dayCell}</td>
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
            : `<th rowspan="2">${esc(L.indexNo)}</th>
        <th rowspan="2">${esc(L.degree)}</th>
        <th rowspan="2">${esc(L.familyStatus)}</th>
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
        <th rowspan="2">${esc(L.increases)}${budgetCodeLines(artIncreases, '13000')}</th>
        <th colspan="2">${esc(L.socialEmployerGroup)}</th>
        <th rowspan="2">${esc(L.dayDed)}</th>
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
        <td class="num">${esc(fmtDaOrBlank(T.dayDed))}</td>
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
      <tr class="tot emp">
        <td colspan="${empColspan}">${esc(L.grossWithEmployer)}</td>
        <td class="num num-imp">${esc(fmtDa(T.grossWithEmployer))}</td>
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
    <div class="sign">
      <div>${esc(place)} ……………</div>
      <div>${esc(L.ordonnateurSign)}</div>
      <div class="code">${esc(doc.ordonnateurCode)}</div>
    </div>
  </footer>
</section>`;
}

const CSS = `
${pageGeometryCss('a3-landscape')}
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: Arial, "Segoe UI", Tahoma, sans-serif;
  font-size: 9pt;
  color: #000;
  background: #fff;
}
.page { direction: rtl; }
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
td.name { text-align: right; max-width: 32mm; }
.lang-fr td.name { text-align: left; }
td.acc { font-family: Consolas, monospace; font-size: 7pt; text-align: center; }
td.day { text-align: center; }
td.day .days { font-size: 7pt; }
td.empty { text-align: center; }
tr.tot td { font-weight: 700; }
tr.recap td { font-weight: 700; }
.foot {
  display: grid;
  direction: ltr;
  grid-template-columns: 2fr 1fr;
  gap: 12px;
  margin-top: 5mm;
  font-size: 10pt;
  font-weight: 700;
}
${AMOUNT_WORDS_CSS}
.sign { text-align: center; direction: rtl; }
.lang-fr .sign { direction: ltr; }
.sign .code { margin-top: 6px; }
`;

export function buildPaieListHtml(
  docs: PaieListDocument[],
  locale: DocumentLocale = 'ar',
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
<style>${CSS}</style>
</head>
<body class="${langClass.trim()}">
${pages}
</body>
</html>`;
}
