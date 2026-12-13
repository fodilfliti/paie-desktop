/**
 * HTML for r_allocation — A3 landscape.
 */
import type { AllocationDocument } from './allocation';
import { allocationLabels } from './allocation';
import type { DocumentLocale } from './decompteHtml';
import { pageGeometryCss, printPaperHintHtml } from '../print/pageGeometry';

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
  const t = doc.totals;

  const rows = doc.rows
    .map(
      (r) => `<tr>
      <td class="n">${r.lineNo}</td>
      <td class="name">${esc(r.fullName)}<br/><span class="grade">${esc(r.gradeLabel)}</span></td>
      <td class="num">${r.enfants}</td>
      <td class="num">${esc(fmtDa(r.primeUnique))}</td>
      <td class="num">${esc(fmtDa(r.primeEnfant))}</td>
      <td class="num">${esc(fmtDa(r.majoration))}</td>
      <td class="num">${esc(fmtDa(r.annuel))}</td>
      <td class="num">${esc(fmtDa(r.mensuel))}</td>
    </tr>`,
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="${locale}" dir="${dir}">
<head>
<meta charset="utf-8"/>
<title>${esc(L.title)}</title>
<style>
${pageGeometryCss('a3-landscape')}
* { box-sizing: border-box; }
body { margin: 0; font-family: Arial, "Noto Naskh Arabic", sans-serif; font-size: 10pt; color: #111; }
.hdr { text-align: center; margin-bottom: 3mm; }
.hdr .rep { font-size: calc(16pt + 4px); font-weight: 800; }
.hdr .org { font-size: 11pt; font-weight: 700; margin-top: 2mm; }
.meta { display: flex; flex-wrap: wrap; gap: 3mm 10mm; justify-content: space-between; margin: 2mm 0 4mm; font-size: 11pt; font-weight: 700; }
table { width: 100%; border-collapse: collapse; }
th, td { border: 1px solid #222; padding: 1.2mm 1.5mm; vertical-align: middle; }
th { background: #eee; font-weight: 700; white-space: nowrap; }
td.num, td.n { text-align: center; font-variant-numeric: tabular-nums; }
td.name { text-align: center; }
.grade { font-size: 9pt; font-weight: 400; }
tfoot td { font-weight: 700; background: #f5f5f5; }
</style>
</head>
<body>
  ${printPaperHintHtml(locale, 'a3-landscape')}
  <div class="page">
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
  </div>
  <table>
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
    </thead>
    <tbody>${rows}</tbody>
    <tfoot>
      <tr>
        <td></td>
        <td>${esc(L.totalAll)}</td>
        <td></td>
        <td class="num">${esc(fmtDa(t.primeUnique))}</td>
        <td class="num">${esc(fmtDa(t.primeEnfant))}</td>
        <td class="num">${esc(fmtDa(t.majoration))}</td>
        <td class="num">${esc(fmtDa(t.annuel))}</td>
        <td class="num">${esc(fmtDa(t.mensuel))}</td>
      </tr>
    </tfoot>
  </table>
  </div>
</body>
</html>`;
}
