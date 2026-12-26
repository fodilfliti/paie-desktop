/**
 * HTML for r_allocation — A4 landscape, paginated.
 * Name is the first column (right side in Arabic). Design box matches A4 landscape.
 */
import type { AllocationDocument, AllocationRow } from './allocation';
import { allocationLabels } from './allocation';
import type { DocumentLocale } from './decompteHtml';
import { payrollMonthNameAr, payrollMonthNameFr } from './payrollMonthNames';
import {
  A4_LANDSCAPE_PRINTABLE,
  pageGeometryCss,
  printPaperHintHtml,
} from '../print/pageGeometry';

/** Two-line rows (name + grade) at official list size on A4 landscape. */
export const ALLOCATION_ROWS_PER_PAGE = 14;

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
      <td class="name">${esc(r.fullName)}<br/><span class="grade">${esc(r.gradeLabel)}</span></td>
      <td class="num" dir="ltr">${r.enfants}</td>
      <td class="num" dir="ltr">${esc(fmtDa(r.primeUnique))}</td>
      <td class="num" dir="ltr">${esc(fmtDa(r.primeEnfant))}</td>
      <td class="num" dir="ltr">${esc(fmtDa(r.majoration))}</td>
      <td class="num" dir="ltr">${esc(fmtDa(r.annuel))}</td>
      <td class="num" dir="ltr">${esc(fmtDa(r.mensuel))}</td>
      <td class="n" dir="ltr">${r.lineNo}</td>
    </tr>`;
}

function footHtml(label: string, t: ReturnType<typeof pageSums>): string {
  return `<tfoot>
      <tr>
        <td class="totlab" colspan="2">${esc(label)}</td>
        <td class="num" dir="ltr">${esc(fmtDa(t.primeUnique))}</td>
        <td class="num" dir="ltr">${esc(fmtDa(t.primeEnfant))}</td>
        <td class="num" dir="ltr">${esc(fmtDa(t.majoration))}</td>
        <td class="num" dir="ltr">${esc(fmtDa(t.annuel))}</td>
        <td class="num" dir="ltr">${esc(fmtDa(t.mensuel))}</td>
        <td></td>
      </tr>
    </tfoot>`;
}

export function buildAllocationHtml(
  doc: AllocationDocument,
  locale: DocumentLocale = 'ar',
): string {
  const fr = locale === 'fr';
  const L = allocationLabels(locale);
  const republicAr = doc.org.republic_ar;
  const republicFr = (doc.org.republic_fr || '').trim().toLocaleUpperCase('fr-FR');
  const ministry = fr ? doc.org.ministry_fr : doc.org.ministry_ar;
  const direction = fr ? doc.org.direction_fr : doc.org.direction_ar;
  const office = fr ? doc.org.office_fr : doc.org.office_ar;
  const employees = fr ? doc.employeesLabel_fr : doc.employeesLabel_ar;
  const period = fr
    ? `${payrollMonthNameFr(doc.month)} ${doc.year}`
    : `${payrollMonthNameAr(doc.month)} ${doc.year}`;
  const dir = fr ? 'ltr' : 'rtl';
  const pages = chunkRows(doc.rows, ALLOCATION_ROWS_PER_PAGE);

  const head = `
    <thead>
      <tr>
        <th>${esc(L.fullName)}</th>
        <th>${esc(L.enfants)}</th>
        <th>${esc(L.primeUnique)}</th>
        <th>${esc(L.primeEnfant)}</th>
        <th>${esc(L.majoration)}</th>
        <th>${esc(L.annuel)}</th>
        <th>${esc(L.mensuel)}</th>
        <th>${esc(L.lineNo)}</th>
      </tr>
    </thead>`;

  const pagesHtml = pages
    .map((chunk, i) => {
      const last = i === pages.length - 1;
      const totals = last ? doc.totals : pageSums(chunk);
      const label = last ? L.totalAll : L.total;
      return `<div class="page${last ? '' : ' break'}">
  <header class="hdr">
    <div class="rep">${esc(republicAr)}</div>
    <div class="rep-fr" dir="ltr">${esc(republicFr)}</div>
    <div class="side">${esc(ministry)}<br/>${esc(direction)}<br/>${esc(office)}</div>
    <div class="ord">${esc(L.ordonnateur)} : <span dir="ltr">${esc(doc.ordonnateurCode)}</span></div>
    <div class="title">${esc(L.title)} — ${esc(period)}</div>
  </header>
  <div class="meta">${esc(employees)}</div>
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
<title></title>
<style>
${pageGeometryCss('a4-landscape', A4_LANDSCAPE_PRINTABLE)}
* { box-sizing: border-box; }
body { margin: 0; font-family: Arial, "Noto Naskh Arabic", sans-serif; font-size: 9.5pt; color: #111; }
.hdr { margin-bottom: 1.5mm; }
.hdr .rep { text-align: center; font-size: 13pt; font-weight: 800; }
.hdr .rep-fr { text-align: center; font-size: 9.5pt; font-weight: 700; margin-top: 0.4mm; letter-spacing: 0.02em; }
.hdr .side { font-size: 9.5pt; font-weight: 700; margin-top: 1.2mm; text-align: ${fr ? 'left' : 'right'}; line-height: 1.35; }
.hdr .ord { font-size: 10pt; font-weight: 700; margin-top: 1mm; text-align: ${fr ? 'left' : 'right'}; }
.hdr .title { text-align: center; font-size: 12pt; font-weight: 800; margin-top: 1.4mm; }
.meta { margin: 1mm 0 2mm; font-size: 9.5pt; font-weight: 700; text-align: ${fr ? 'left' : 'right'}; }
table { width: 100%; border-collapse: collapse; font-size: 9.5pt; }
th, td { border: 1px solid #222; padding: 0.8mm 1.1mm; vertical-align: middle; }
th { background: #eee; font-weight: 700; font-size: 9pt; text-align: center; }
td.num, td.n { text-align: center; font-variant-numeric: tabular-nums; }
td.n { width: 12mm; font-weight: 700; }
td.name { text-align: ${fr ? 'left' : 'right'}; font-weight: 600; }
.grade { font-size: 8.5pt; font-weight: 400; }
tfoot td { font-weight: 700; background: #f5f5f5; font-size: 9.5pt; text-align: center; }
tfoot td.totlab { text-align: ${fr ? 'left' : 'right'}; }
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
