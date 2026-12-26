/**
 * HTML for r_allocation — A4 landscape, split into readable pages.
 * Design box matches the default paper so preview does not zoom the type down.
 */
import type { AllocationDocument, AllocationRow } from './allocation';
import { allocationLabels } from './allocation';
import type { DocumentLocale } from './decompteHtml';
import {
  A4_LANDSCAPE_PRINTABLE,
  pageGeometryCss,
  printPaperHintHtml,
} from '../print/pageGeometry';

/** Two-line rows (name + grade) at 12pt on A4 landscape, with room for the total. */
export const ALLOCATION_ROWS_PER_PAGE = 9;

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

function chunkRows(rows: readonly AllocationRow[], size: number): AllocationRow[][] {
  if (rows.length === 0) return [[]];
  const out: AllocationRow[][] = [];
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
  return out;
}

function pageSums(rows: readonly AllocationRow[]) {
  return {
    primeUnique: round2(rows.reduce((s, r) => s + r.primeUnique, 0)),
    primeEnfant: round2(rows.reduce((s, r) => s + r.primeEnfant, 0)),
    majoration: round2(rows.reduce((s, r) => s + r.majoration, 0)),
    annuel: round2(rows.reduce((s, r) => s + r.annuel, 0)),
    mensuel: round2(rows.reduce((s, r) => s + r.mensuel, 0)),
  };
}

function rowHtml(r: AllocationRow): string {
  return `<tr>
      <td class="n">${r.lineNo}</td>
      <td class="name">${esc(r.fullName)}<br/><span class="grade">${esc(r.gradeLabel)}</span></td>
      <td class="num">${r.enfants}</td>
      <td class="num" dir="ltr">${esc(fmtDa(r.primeUnique))}</td>
      <td class="num" dir="ltr">${esc(fmtDa(r.primeEnfant))}</td>
      <td class="num" dir="ltr">${esc(fmtDa(r.majoration))}</td>
      <td class="num" dir="ltr">${esc(fmtDa(r.annuel))}</td>
      <td class="num" dir="ltr">${esc(fmtDa(r.mensuel))}</td>
    </tr>`;
}

function footHtml(
  label: string,
  t: ReturnType<typeof pageSums>,
): string {
  return `<tfoot>
      <tr>
        <td></td>
        <td>${esc(label)}</td>
        <td></td>
        <td class="num" dir="ltr">${esc(fmtDa(t.primeUnique))}</td>
        <td class="num" dir="ltr">${esc(fmtDa(t.primeEnfant))}</td>
        <td class="num" dir="ltr">${esc(fmtDa(t.majoration))}</td>
        <td class="num" dir="ltr">${esc(fmtDa(t.annuel))}</td>
        <td class="num" dir="ltr">${esc(fmtDa(t.mensuel))}</td>
      </tr>
    </tfoot>`;
}

export function buildAllocationHtml(
  doc: AllocationDocument,
  locale: DocumentLocale = 'ar',
): string {
  const fr = locale === 'fr';
  const L = allocationLabels(locale);
  const republic = fr ? doc.org.republic_fr : doc.org.republic_ar;
  const ministry = fr ? doc.org.ministry_fr : doc.org.ministry_ar;
  const office = fr ? doc.org.office_fr : doc.org.office_ar;
  const employees = fr ? doc.employeesLabel_fr : doc.employeesLabel_ar;
  const dir = fr ? 'ltr' : 'rtl';
  const pages = chunkRows(doc.rows, ALLOCATION_ROWS_PER_PAGE);
  const pageWord = fr ? 'Page' : 'صفحة';

  const head = `
    <thead>
      <tr>
        <th>${esc(L.lineNo)}</th>
        <th>${esc(L.fullName)}</th>
        <th>${esc(L.enfants)}</th>
        <th>${esc(L.primeUnique)}</th>
        <th>${esc(L.primeEnfant)}</th>
        <th>${esc(L.majoration)}</th>
        <th>${esc(L.annuel)}</th>
        <th>${esc(L.mensuel)}</th>
      </tr>
    </thead>`;

  const pagesHtml = pages
    .map((chunk, i) => {
      const last = i === pages.length - 1;
      const totals = last ? doc.totals : pageSums(chunk);
      const label = last ? L.totalAll : L.total;
      return `<div class="page${last ? '' : ' break'}">
  <header class="hdr">
    <div class="rep">${esc(republic)}</div>
    <div class="org">${esc(ministry)} — ${esc(office)}</div>
    <div class="org">${esc(L.ordonnateur)} : ${esc(doc.ordonnateurCode)}</div>
    <div class="org">${esc(L.engagement)} ${doc.year}</div>
    <div class="org">${esc(L.title)} — ${esc(doc.periodLabel)}</div>
  </header>
  <div class="meta">
    <div>${esc(employees)}</div>
    <div>${esc(L.sheet)}</div>
    <div>${pageWord} <span dir="ltr">${i + 1} / ${pages.length}</span></div>
  </div>
  <table>
    ${head}
    <tbody>${chunk.map(rowHtml).join('\n')}</tbody>
    ${chunk.length > 0 ? footHtml(label, totals) : ''}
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
${pageGeometryCss('a4-landscape', A4_LANDSCAPE_PRINTABLE)}
* { box-sizing: border-box; }
body { margin: 0; font-family: Arial, "Noto Naskh Arabic", sans-serif; font-size: 12pt; color: #111; }
.hdr { text-align: center; margin-bottom: 2mm; }
.hdr .rep { font-size: 16pt; font-weight: 800; }
.hdr .org { font-size: 12pt; font-weight: 700; margin-top: 1mm; }
.meta { display: flex; flex-wrap: wrap; gap: 2mm 8mm; justify-content: space-between; margin: 1.5mm 0 2.5mm; font-size: 12pt; font-weight: 700; }
table { width: 100%; border-collapse: collapse; font-size: 12pt; }
th, td { border: 1px solid #222; padding: 1.4mm 1.6mm; vertical-align: middle; }
th { background: #eee; font-weight: 700; font-size: 11pt; }
td.num, td.n { text-align: center; font-variant-numeric: tabular-nums; }
td.name { text-align: center; font-weight: 600; }
.grade { font-size: 10.5pt; font-weight: 400; }
tfoot td { font-weight: 700; background: #f5f5f5; font-size: 12pt; }
.page.break { break-after: page; page-break-after: always; }
tr { break-inside: avoid; page-break-inside: avoid; }
</style>
</head>
<body>
  ${printPaperHintHtml(locale, 'a4-landscape')}
  ${pagesHtml}
</body>
</html>`;
}
