/**
 * HTML for r_prelevements — A4 portrait, split into pages.
 */
import type { PrelevementsDocument, PrelevementsRow } from './prelevements';
import { prelevementsLabels } from './prelevements';
import type { DocumentLocale } from './decompteHtml';
import { pageGeometryCss, printPaperHintHtml } from '../print/pageGeometry';

export const PRELEVEMENTS_ROWS_PER_PAGE = 22;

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
      <td class="n">${r.lineNo}</td>
      <td>${esc(r.lastName)}</td>
      <td>${esc(r.firstName)}</td>
      <td class="mat" dir="ltr">${esc(r.matricule)}</td>
      <td class="num" dir="ltr">${esc(fmtDa(r.amount))}</td>
    </tr>`;
}

export function buildPrelevementsHtml(
  doc: PrelevementsDocument,
  locale: DocumentLocale = 'ar',
): string {
  const fr = locale === 'fr';
  const L = prelevementsLabels(locale);
  const republic = fr ? doc.org.republic_fr : doc.org.republic_ar;
  const ministry = fr ? doc.org.ministry_fr : doc.org.ministry_ar;
  const office = fr ? doc.org.office_fr : doc.org.office_ar;
  const place = fr ? doc.org.place_fr : doc.org.place_ar;
  const dir = fr ? 'ltr' : 'rtl';
  const pageWord = fr ? 'Page' : 'صفحة';
  const pageTotal = fr ? 'Total page' : 'مجموع الصفحة';

  const pages: PrelevementsRow[][] = [];
  for (let i = 0; i < doc.rows.length; i += PRELEVEMENTS_ROWS_PER_PAGE) {
    pages.push(doc.rows.slice(i, i + PRELEVEMENTS_ROWS_PER_PAGE));
  }
  if (pages.length === 0) pages.push([]);

  const pagesHtml = pages
    .map((chunk, i) => {
      const last = i === pages.length - 1;
      const chunkTotal = round2(chunk.reduce((s, r) => s + r.amount, 0));
      const footLabel = last ? L.total : pageTotal;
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
      return `<div class="page${last ? '' : ' break'}">
  <header class="hdr">
    <div class="rep">${esc(republic)}</div>
    <div class="org">${esc(ministry)}\n${esc(office)}\n${esc(place)}</div>
    <div class="title">${esc(L.title)}</div>
    <div class="mois">${esc(doc.periodLabel)} — ${pageWord} <span dir="ltr">${i + 1} / ${pages.length}</span></div>
  </header>
  <table>
    <thead>
      <tr>
        <th>${esc(L.lineNo)}</th>
        <th>${esc(L.lastName)}</th>
        <th>${esc(L.firstName)}</th>
        <th>${esc(L.matricule)}</th>
        <th>${esc(L.amount)}</th>
      </tr>
    </thead>
    <tbody>${chunk.map(rowHtml).join('\n')}</tbody>
    ${foot}
  </table>
</div>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="${locale}" dir="${dir}">
<head>
<meta charset="utf-8"/>
<title>${esc(L.title)}</title>
<style>
${pageGeometryCss('a4-portrait')}
* { box-sizing: border-box; }
body { margin: 0; font-family: Arial, "Noto Naskh Arabic", sans-serif; font-size: 12pt; color: #111; }
.hdr { text-align: center; margin-bottom: 3mm; }
.hdr .rep { font-size: 15pt; font-weight: 700; }
.hdr .org { font-size: 12pt; font-weight: 700; margin-top: 1.2mm; white-space: pre-line; }
.hdr .title { font-size: 13.5pt; font-weight: 800; margin-top: 2.5mm; }
.hdr .mois { font-size: 12.5pt; font-weight: 700; margin-top: 1.5mm; }
table { width: 100%; border-collapse: collapse; margin-top: 2mm; font-size: 12pt; }
th, td { border: 1px solid #333; padding: 1.7mm 2mm; }
th { background: #f2f2f2; font-weight: 700; font-size: 12pt; }
td.n, td.mat { text-align: center; }
td.num { text-align: center; font-variant-numeric: tabular-nums; }
tfoot td { font-weight: 700; background: #f7f7f7; }
.page.break { break-after: page; page-break-after: always; }
tr { break-inside: avoid; page-break-inside: avoid; }
</style>
</head>
<body>
  ${printPaperHintHtml(locale, 'a4-portrait')}
  ${pagesHtml}
</body>
</html>`;
}
