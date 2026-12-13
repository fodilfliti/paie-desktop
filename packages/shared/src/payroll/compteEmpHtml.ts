/**
 * HTML for r_compte_emp — A4 portrait, groups by grade.
 */
import type { CompteEmpDocument } from './compteEmp';
import { compteEmpLabels } from './compteEmp';
import type { DocumentLocale } from './decompteHtml';
import { pageGeometryCss, printPaperHintHtml } from '../print/pageGeometry';

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildCompteEmpHtml(
  doc: CompteEmpDocument,
  locale: DocumentLocale = 'ar',
): string {
  const fr = locale === 'fr';
  const L = compteEmpLabels(locale);
  const republic = fr ? doc.org.republic_fr : doc.org.republic_ar;
  const ministry = fr ? doc.org.ministry_fr : doc.org.ministry_ar;
  const office = fr ? doc.org.office_fr : doc.org.office_ar;
  const place = fr ? doc.org.place_fr : doc.org.place_ar;
  const employees = fr ? doc.employeesLabel_fr : doc.employeesLabel_ar;
  const dir = fr ? 'ltr' : 'rtl';

  const body = doc.groups
    .map((g) => {
      const rows = g.rows
        .map(
          (r) => `<tr>
        <td class="n">${r.lineNo}</td>
        <td>${esc(r.lastName)}</td>
        <td>${esc(r.firstName)}</td>
        <td class="acc">${esc(r.account)}</td>
        <td class="mat">${esc(r.matricule)}</td>
      </tr>`,
        )
        .join('\n');
      return `<section class="grade">
  <div class="grade-hdr"><span class="lab">${esc(L.grade)}</span> <strong>${esc(g.gradeLabel)}</strong></div>
  <table>
    <thead>
      <tr>
        <th>${esc(L.lineNo)}</th>
        <th>${esc(L.lastName)}</th>
        <th>${esc(L.firstName)}</th>
        <th>${esc(L.account)}</th>
        <th>${esc(L.matricule)}</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
</section>`;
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
body { margin: 0; font-family: Arial, "Noto Naskh Arabic", sans-serif; font-size: 11pt; color: #111; }
.hdr { text-align: center; margin-bottom: 4mm; }
.hdr .rep { font-size: calc(16pt + 4px); font-weight: 700; }
.hdr .org { font-size: 12pt; font-weight: 700; margin-top: 2mm; white-space: pre-line; }
.hdr .title { font-size: 14pt; font-weight: 800; margin-top: 4mm; text-decoration: underline; }
.meta { display: flex; justify-content: space-between; margin: 3mm 0; font-size: 10pt; }
.grade { margin-bottom: 5mm; page-break-inside: avoid; }
.grade-hdr { margin: 2mm 0; font-size: 12pt; }
.grade-hdr .lab { margin-inline-end: 2mm; }
table { width: 100%; border-collapse: collapse; font-size: 10pt; }
th, td { border: 1px solid #333; padding: 1.5mm 2mm; }
th { background: #f2f2f2; font-weight: 700; }
td.n { text-align: center; width: 12mm; }
td.acc, td.mat { font-family: "Courier New", monospace; text-align: center; }
</style>
</head>
<body>
  <header class="hdr">
    <div class="rep">${esc(republic)}</div>
    <div class="org">${esc(ministry)}\n${esc(office)}\n${esc(place)}</div>
    <div class="title">${esc(L.title)}</div>
    <div>${esc(L.byGrade)}</div>
  </header>
  <div class="meta">
    <div>${esc(employees)}</div>
    <div>${esc(doc.printDate)}</div>
    <div>${doc.headcount}</div>
  </div>
  ${body}
</body>
</html>`;
}
