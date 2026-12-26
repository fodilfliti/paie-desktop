/**
 * HTML for r_compte_emp — A4 portrait, grouped by grade, split into pages.
 */
import type { CompteEmpDocument, CompteEmpRow } from './compteEmp';
import { compteEmpLabels } from './compteEmp';
import type { DocumentLocale } from './decompteHtml';
import { pageGeometryCss, printPaperHintHtml } from '../print/pageGeometry';

export const COMPTE_EMP_ROWS_PER_PAGE = 20;

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

interface FlatRow extends CompteEmpRow {
  gradeLabel: string;
  gradeStart: boolean;
}

function flatten(doc: CompteEmpDocument): FlatRow[] {
  const out: FlatRow[] = [];
  for (const g of doc.groups) {
    g.rows.forEach((r, i) => {
      out.push({ ...r, gradeLabel: g.gradeLabel, gradeStart: i === 0 });
    });
  }
  return out;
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
  const pageWord = fr ? 'Page' : 'صفحة';
  const flat = flatten(doc);

  const pages: FlatRow[][] = [];
  for (let i = 0; i < flat.length; i += COMPTE_EMP_ROWS_PER_PAGE) {
    pages.push(flat.slice(i, i + COMPTE_EMP_ROWS_PER_PAGE));
  }
  if (pages.length === 0) pages.push([]);

  const pagesHtml = pages
    .map((chunk, pi) => {
      const last = pi === pages.length - 1;
      let body = '';
      let openGrade = '';
      const closeTable = () => {
        if (openGrade) body += `</tbody></table></section>`;
      };
      for (const r of chunk) {
        if (r.gradeLabel !== openGrade) {
          closeTable();
          openGrade = r.gradeLabel;
          const cont = !r.gradeStart ? (fr ? ' (suite)' : ' (تابع)') : '';
          body += `<section class="grade">
  <div class="grade-hdr"><span class="lab">${esc(L.grade)}</span> <strong>${esc(r.gradeLabel)}${cont}</strong></div>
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
    <tbody>`;
        }
        body += `<tr>
        <td class="n">${r.lineNo}</td>
        <td>${esc(r.lastName)}</td>
        <td>${esc(r.firstName)}</td>
        <td class="acc" dir="ltr">${esc(r.account)}</td>
        <td class="mat" dir="ltr">${esc(r.matricule)}</td>
      </tr>`;
      }
      closeTable();
      return `<div class="page${last ? '' : ' break'}">
  <header class="hdr">
    <div class="rep">${esc(republic)}</div>
    <div class="org">${esc(ministry)}\n${esc(office)}\n${esc(place)}</div>
    <div class="title">${esc(L.title)}</div>
    <div>${esc(L.byGrade)}</div>
  </header>
  <div class="meta">
    <div>${esc(employees)}</div>
    <div dir="ltr">${esc(doc.printDate)}</div>
    <div>${doc.headcount}</div>
    <div>${pageWord} <span dir="ltr">${pi + 1} / ${pages.length}</span></div>
  </div>
  ${body}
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
.hdr { text-align: center; margin-bottom: 2.5mm; }
.hdr .rep { font-size: 15pt; font-weight: 700; }
.hdr .org { font-size: 12pt; font-weight: 700; margin-top: 1.2mm; white-space: pre-line; }
.hdr .title { font-size: 14.5pt; font-weight: 800; margin-top: 2.5mm; text-decoration: underline; }
.meta { display: flex; justify-content: space-between; margin: 2mm 0 3mm; font-size: 12pt; font-weight: 700; }
.grade { margin-bottom: 3.5mm; }
.grade-hdr { margin: 1.5mm 0; font-size: 13pt; }
.grade-hdr .lab { margin-inline-end: 2mm; }
table { width: 100%; border-collapse: collapse; font-size: 12pt; }
th, td { border: 1px solid #333; padding: 1.5mm 2mm; }
th { background: #f2f2f2; font-weight: 700; }
td.n { text-align: center; width: 14mm; }
td.acc, td.mat { text-align: center; font-variant-numeric: tabular-nums; }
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
