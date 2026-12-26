/**
 * HTML for r_prelevements — A4 portrait list, split into pages.
 * Columns follow the official sheet: الرقم | الترقيم | اللقب | الإسم | المبلغ المقتطع.
 * Title stays the short name the office asked to print.
 */
import type { PrelevementsDocument, PrelevementsRow } from './prelevements';
import { prelevementsLabels } from './prelevements';
import type { DocumentLocale } from './decompteHtml';
import { AMOUNT_WORDS_CSS, amountWordsLineHtml } from './amountWordsLine';
import { payrollMonthNameAr, payrollMonthNameFr } from './payrollMonthNames';
import { pageGeometryCss, printPaperHintHtml } from '../print/pageGeometry';

/** A4 portrait: header + 9.5pt rows leave room for the total and amount in words. */
export const PRELEVEMENTS_ROWS_PER_PAGE = 34;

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

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function rowHtml(r: PrelevementsRow): string {
  return `<tr>
      <td class="n" dir="ltr">${r.lineNo}</td>
      <td class="mat" dir="ltr">${esc(r.matricule)}</td>
      <td class="name">${esc(r.lastName)}</td>
      <td class="name">${esc(r.firstName)}</td>
      <td class="num" dir="ltr">${esc(fmtDa(r.amount))}</td>
    </tr>`;
}

export function buildPrelevementsHtml(
  doc: PrelevementsDocument,
  locale: DocumentLocale = 'ar',
): string {
  const fr = locale === 'fr';
  const L = prelevementsLabels(locale);
  const republicAr = doc.org.republic_ar;
  const republicFr = (doc.org.republic_fr || '').trim().toLocaleUpperCase('fr-FR');
  const ministry = fr ? doc.org.ministry_fr : doc.org.ministry_ar;
  const direction = fr ? doc.org.direction_fr : doc.org.direction_ar;
  const office = fr ? doc.org.office_fr : doc.org.office_ar;
  const period = fr
    ? `${payrollMonthNameFr(doc.month)} ${doc.year}`
    : `${payrollMonthNameAr(doc.month)} ${doc.year}`;
  const dir = fr ? 'ltr' : 'rtl';
  const words = fr ? doc.amountInWords_fr : doc.amountInWords_ar;

  const pages: PrelevementsRow[][] = [];
  for (let i = 0; i < doc.rows.length; i += PRELEVEMENTS_ROWS_PER_PAGE) {
    pages.push(doc.rows.slice(i, i + PRELEVEMENTS_ROWS_PER_PAGE));
  }
  if (pages.length === 0) pages.push([]);

  const pagesHtml = pages
    .map((chunk, i) => {
      const last = i === pages.length - 1;
      const chunkTotal = round2(chunk.reduce((s, r) => s + r.amount, 0));
      const footLabel = last ? L.totalAll : L.total;
      const footAmount = last ? doc.total : chunkTotal;
      const foot =
        chunk.length === 0
          ? ''
          : `<tfoot>
      <tr>
        <td colspan="4">${esc(footLabel)}</td>
        <td class="num" dir="ltr">${esc(fmtDa(footAmount))}</td>
      </tr>
    </tfoot>`;
      const wordsLine = last
        ? `<footer class="foot">${amountWordsLineHtml(L.amountWordsPrefix, words, fr ? 'fr' : 'ar', esc)}</footer>`
        : '';
      return `<div class="page${last ? '' : ' break'}">
  <header class="hdr">
    <div class="rep">${esc(republicAr)}</div>
    <div class="rep-fr" dir="ltr">${esc(republicFr)}</div>
    <div class="side">${esc(ministry)}<br/>${esc(direction)}<br/>${esc(office)}</div>
    <div class="ord">${esc(L.ordonnateur)} : <span dir="ltr">${esc(doc.ordonnateurCode)}</span></div>
    <div class="title">${esc(L.title)} — ${esc(period)}</div>
  </header>
  <table>
    <thead>
      <tr>
        <th>${esc(L.lineNo)}</th>
        <th>${esc(L.matricule)}</th>
        <th>${esc(L.lastName)}</th>
        <th>${esc(L.firstName)}</th>
        <th>${esc(L.amount)}</th>
      </tr>
    </thead>
    <tbody>${chunk.map(rowHtml).join('\n')}</tbody>
    ${foot}
  </table>
  ${wordsLine}
</div>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="${locale}" dir="${dir}">
<head>
<meta charset="utf-8"/>
<title></title>
<style>
${pageGeometryCss('a4-portrait')}
* { box-sizing: border-box; }
body { margin: 0; font-family: Arial, "Noto Naskh Arabic", sans-serif; font-size: 9.5pt; color: #111; }
.hdr { margin-bottom: 2mm; }
.hdr .rep { text-align: center; font-size: 13pt; font-weight: 800; }
.hdr .rep-fr { text-align: center; font-size: 9.5pt; font-weight: 700; margin-top: 0.4mm; letter-spacing: 0.02em; }
.hdr .side { font-size: 9.5pt; font-weight: 700; margin-top: 1.2mm; text-align: ${fr ? 'left' : 'right'}; line-height: 1.35; }
.hdr .ord { font-size: 10pt; font-weight: 700; margin-top: 1mm; text-align: ${fr ? 'left' : 'right'}; }
.hdr .title { text-align: center; font-size: 12pt; font-weight: 800; margin-top: 1.4mm; }
table { width: 100%; border-collapse: collapse; font-size: 9.5pt; }
th, td { border: 1px solid #222; padding: 0.9mm 1.4mm; vertical-align: middle; }
th { background: #eee; font-weight: 700; font-size: 9pt; }
td.n, td.mat, td.num { text-align: center; font-variant-numeric: tabular-nums; }
td.n { width: 14mm; }
td.mat { width: 24mm; }
td.name { text-align: center; font-weight: 600; }
td.num { width: 32mm; }
tfoot td { font-weight: 700; background: #f5f5f5; }
.foot { margin-top: 3mm; font-size: 9.5pt; font-weight: 700; }
.page.break { break-after: page; page-break-after: always; }
tr { break-inside: avoid; page-break-inside: avoid; }
${AMOUNT_WORDS_CSS}
</style>
</head>
<body>
  ${printPaperHintHtml(locale, 'a4-portrait')}
  ${pagesHtml}
</body>
</html>`;
}
