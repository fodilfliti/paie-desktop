/**
 * HTML for r_rendement — A3 landscape beneficiary list.
 */
import type { RendementListDocument } from './rendementList';
import { rendementListLabels } from './rendementList';
import type { DocumentLocale } from './decompteHtml';
import { AMOUNT_WORDS_CSS, amountWordsLineHtml } from './amountWordsLine';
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

export function buildRendementListHtml(
  doc: RendementListDocument,
  locale: DocumentLocale = 'ar',
): string {
  const fr = locale === 'fr';
  const L = rendementListLabels(locale);
  const republic = fr ? doc.org.republic_fr : doc.org.republic_ar;
  const ministry = fr ? doc.org.ministry_fr : doc.org.ministry_ar;
  const office = fr ? doc.org.office_fr : doc.org.office_ar;
  const place = fr ? doc.org.place_fr : doc.org.place_ar;
  const employees = fr ? doc.employeesLabel_fr : doc.employeesLabel_ar;
  const payMode = fr ? doc.paymentMode_fr : doc.paymentMode_ar;
  const quarter = fr ? doc.quarterLabel_fr : doc.quarterLabel_ar;
  const words = fr ? doc.amountInWords_fr : doc.amountInWords_ar;
  const dir = fr ? 'ltr' : 'rtl';
  const title = L.title.replace(/\n/g, '<br/>');
  const T = doc.totals;

  const body = doc.rows
    .map(
      (r) => `<tr>
      <td class="n">${r.lineNo}</td>
      <td class="mat">${esc(r.matricule)}</td>
      <td class="name">${esc(r.fullName)}</td>
      <td>${esc(r.gradeLabel)}</td>
      <td class="n">${esc(r.note)}</td>
      <td class="n">${esc(r.categoryNo)}${r.baseIndex ? ` / ${esc(r.baseIndex)}` : ''}</td>
      <td class="n">${esc(r.echelon)}</td>
      <td class="n">${esc(r.maritalStatus)}</td>
      <td class="num">${esc(fmtDa(r.brutMensuel))}</td>
      <td class="num">${esc(fmtDa(r.brutTrimestriel))}</td>
      <td class="num">${esc(fmtDa(r.ss))}</td>
      <td class="num">${esc(fmtDa(r.irg))}</td>
      <td class="num net">${esc(fmtDa(r.net))}</td>
    </tr>`,
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="${locale}" dir="${dir}">
<head>
<meta charset="utf-8"/>
<title>${esc(L.title.replace(/\n/g, ' '))}</title>
<style>
${pageGeometryCss('a3-landscape')}
* { box-sizing: border-box; }
body { margin: 0; font-family: Arial, "Noto Naskh Arabic", sans-serif; font-size: 9pt; color: #111; }
.hdr { display: flex; justify-content: space-between; gap: 6mm; margin-bottom: 3mm; }
.hdr-title { flex: 0 0 42%; font-size: 14pt; font-weight: 800; text-align: center; line-height: 1.25; }
.hdr-org { flex: 1; text-align: ${fr ? 'left' : 'right'}; font-size: 11pt; font-weight: 700; line-height: 1.35; }
.meta { display: flex; flex-wrap: wrap; gap: 2mm 4mm; margin: 2mm 0 3mm; font-size: 8.5pt; border: 1px solid #333; padding: 2mm; }
.meta span { white-space: nowrap; }
.meta b { margin-inline-end: 1mm; }
table { width: 100%; border-collapse: collapse; font-size: 8pt; }
th, td { border: 1px solid #333; padding: 1mm 1.2mm; vertical-align: middle; }
th { background: #f0f0f0; font-weight: 700; text-align: center; }
td.n, td.mat, td.num { text-align: center; }
td.name { text-align: ${fr ? 'left' : 'right'}; }
td.net { font-weight: 700; }
tfoot td { font-weight: 700; background: #f7f7f7; }
.foot { margin-top: 3mm; font-size: 9pt; }
.foot .row { display: flex; justify-content: space-between; gap: 4mm; margin: 1.5mm 0; }
${AMOUNT_WORDS_CSS}
</style>
</head>
<body>
  ${printPaperHintHtml(locale, 'a3-landscape')}
  <div class="page">
    <header class="hdr">
      <div class="hdr-title">${title}</div>
      <div class="hdr-org">
        <div>${esc(republic)}</div>
        <div>${esc(ministry)}</div>
        <div>${esc(place)}</div>
        <div>${esc(office)}</div>
      </div>
    </header>
    <div class="meta">
      <span><b>${esc(L.fiscalYear)}</b>${doc.year}</span>
      <span><b>${esc(L.quarter)}</b>${esc(quarter)}</span>
      <span><b>${esc(L.date)}</b>${esc(doc.printDate)}</span>
      <span><b>${esc(L.ordonnateur)}</b>${esc(doc.ordonnateurCode)}</span>
      <span><b>${esc(L.employeesSection)}</b>${esc(employees)}</span>
      <span><b>${esc(L.paymentMode)}</b>${esc(payMode)}</span>
      <span><b>N</b>${doc.headcount}</span>
    </div>
    <table>
      <thead>
        <tr>
          <th>${esc(L.lineNo)}</th>
          <th>${esc(L.matricule)}</th>
          <th>${esc(L.designation)}</th>
          <th>${esc(L.grade)}</th>
          <th>${esc(L.note)}</th>
          <th>${esc(L.category)}</th>
          <th>${esc(L.echelon)}</th>
          <th>${esc(L.marital)}</th>
          <th>${esc(L.brutMensuel)}</th>
          <th>${esc(L.brutTri)}</th>
          <th>${esc(L.ss)}</th>
          <th>${esc(L.irg)}</th>
          <th>${esc(L.net)}</th>
        </tr>
      </thead>
      <tbody>${body}</tbody>
      <tfoot>
        <tr>
          <td colspan="8"></td>
          <td class="num">${esc(fmtDa(T.brutMensuel))}</td>
          <td class="num">${esc(fmtDa(T.brutTrimestriel))}</td>
          <td class="num">${esc(fmtDa(T.ss))}</td>
          <td class="num">${esc(fmtDa(T.irg))}</td>
          <td class="num net">${esc(fmtDa(T.net))}</td>
        </tr>
      </tfoot>
    </table>
    <div class="foot">
      <div class="row"><span>${esc(L.employer25)}</span><strong>${esc(fmtDa(T.employerShare))}</strong></div>
      <div class="row"><span>${esc(L.totalWithEmployer)}</span><strong>${esc(fmtDa(T.brutWithEmployer))}</strong></div>
      ${amountWordsLineHtml(L.amountWords, words, locale, esc)}
    </div>
  </div>
</body>
</html>`;
}
