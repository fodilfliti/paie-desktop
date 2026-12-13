/**
 * HTML for r_prelevements — A4 portrait.
 */
import type { PrelevementsDocument } from './prelevements';
import { prelevementsLabels } from './prelevements';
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

  const rows = doc.rows
    .map(
      (r) => `<tr>
      <td class="n">${r.lineNo}</td>
      <td>${esc(r.lastName)}</td>
      <td>${esc(r.firstName)}</td>
      <td class="mat">${esc(r.matricule)}</td>
      <td class="num">${esc(fmtDa(r.amount))}</td>
    </tr>`,
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="${locale}" dir="${dir}">
<head>
<meta charset="utf-8"/>
<title>${esc(L.title)}</title>
<style>
${pageGeometryCss('a4-portrait')}
* { box-sizing: border-box; }
body { margin: 0; font-family: Arial, "Noto Naskh Arabic", sans-serif; font-size: 11pt; color: #111; }
.hdr { text-align: center; margin-bottom: 5mm; }
.hdr .rep { font-size: calc(16pt + 4px); font-weight: 700; }
.hdr .org { font-size: 12pt; font-weight: 700; margin-top: 2mm; white-space: pre-line; }
.hdr .title { font-size: 13pt; font-weight: 800; margin-top: 5mm; }
.hdr .mois { font-size: 14pt; font-weight: 700; margin-top: 3mm; }
table { width: 100%; border-collapse: collapse; margin-top: 3mm; }
th, td { border: 1px solid #333; padding: 1.5mm 2mm; }
th { background: #f2f2f2; font-weight: 700; }
td.n, td.mat { text-align: center; }
td.num { text-align: center; font-variant-numeric: tabular-nums; font-family: "Courier New", monospace; }
tfoot td { font-weight: 700; background: #f7f7f7; }
</style>
</head>
<body>
  <header class="hdr">
    <div class="rep">${esc(republic)}</div>
    <div class="org">${esc(ministry)}\n${esc(office)}\n${esc(place)}</div>
    <div class="title">${esc(L.title)}</div>
    <div class="mois">${esc(doc.periodLabel)}</div>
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
    <tbody>${rows}</tbody>
    <tfoot>
      <tr>
        <td colspan="4">${esc(L.total)}</td>
        <td class="num">${esc(fmtDa(doc.total))}</td>
      </tr>
    </tfoot>
  </table>
</body>
</html>`;
}
