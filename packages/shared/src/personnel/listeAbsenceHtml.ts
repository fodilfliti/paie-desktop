/**
 * HTML for r_liste_absence.
 */
import type { ListeAbsenceDocument } from './listeAbsence';
import { listeAbsenceLabels } from './listeAbsence';
import type { DocumentLocale } from '../payroll/decompteHtml';
import { pageGeometryCss, printPaperHintHtml } from '../print/pageGeometry';

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildListeAbsenceHtml(
  doc: ListeAbsenceDocument,
  locale: DocumentLocale = 'ar',
): string {
  const fr = locale === 'fr';
  const L = listeAbsenceLabels(locale);
  const republic = fr ? doc.org.republic_fr : doc.org.republic_ar;
  const ministry = fr ? doc.org.ministry_fr : doc.org.ministry_ar;
  const office = fr ? doc.org.office_fr : doc.org.office_ar;
  const place = fr ? doc.org.place_fr : doc.org.place_ar;
  const dir = fr ? 'ltr' : 'rtl';
  const subtitle = `${L.forMonth} ${doc.monthLabel} ${doc.year}`;

  const body = doc.rows
    .map(
      (r) => `<tr>
      <td class="n">${r.lineNo}</td>
      <td>${esc(r.fullName)}</td>
      <td>${esc(r.serviceLabel)}</td>
      <td class="d">${esc(r.dateFrom)}</td>
      <td class="d">${esc(r.dateTo)}</td>
      <td class="n">${r.days}</td>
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
.hdr { text-align: center; margin-bottom: 4mm; }
.hdr .rep { font-size: 16pt; font-weight: 700; }
.hdr .org { font-size: 12pt; font-weight: 700; margin-top: 2mm; white-space: pre-line; }
.hdr .title { font-size: 14pt; font-weight: 800; margin-top: 4mm; text-decoration: underline; }
.hdr .sub { margin-top: 2mm; font-weight: 700; }
.meta { display: flex; justify-content: space-between; margin: 3mm 0; font-size: 10pt; }
table { width: 100%; border-collapse: collapse; font-size: 9.5pt; }
th, td { border: 1px solid #333; padding: 1.5mm; }
th { background: #f2f2f2; font-weight: 700; }
td.n, td.d { text-align: center; }
</style>
</head>
<body>
  <header class="hdr">
    <div class="rep">${esc(republic)}</div>
    <div class="org">${esc(ministry)}\n${esc(office)}\n${esc(place)}</div>
    <div class="title">${esc(L.title)}</div>
    <div class="sub">${esc(subtitle)}</div>
  </header>
  <div class="meta"><div>${doc.headcount}</div><div>${esc(doc.printDate)}</div></div>
  <table>
    <thead>
      <tr>
        <th>${esc(L.lineNo)}</th>
        <th>${esc(L.worker)}</th>
        <th>${esc(L.service)}</th>
        <th>${esc(L.from)}</th>
        <th>${esc(L.to)}</th>
        <th>${esc(L.days)}</th>
      </tr>
    </thead>
    <tbody>${body}</tbody>
  </table>
</body>
</html>`;
}
