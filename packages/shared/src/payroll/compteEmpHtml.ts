/**
 * HTML for r_compte_emp — A4 portrait, grouped by grade, split into pages.
 * Columns: الرقم | اللقب | الإسم | طريقة الدفع | رقم الحساب | الترقيم.
 * طريقة الدفع is the shortcut only (CCP, TRESOR, BDL, …).
 */
import type { CompteEmpDocument, CompteEmpRow } from './compteEmp';
import { compteEmpLabels } from './compteEmp';
import type { DocumentLocale } from './decompteHtml';
import { pageGeometryCss, printPaperHintHtml } from '../print/pageGeometry';

export const COMPTE_EMP_ROWS_PER_PAGE = 22;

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
  const republicAr = doc.org.republic_ar;
  const republicFr = (doc.org.republic_fr || '').trim().toLocaleUpperCase('fr-FR');
  const ministry = fr ? doc.org.ministry_fr : doc.org.ministry_ar;
  const direction = fr ? doc.org.direction_fr : doc.org.direction_ar;
  const office = fr ? doc.org.office_fr : doc.org.office_ar;
  const employees = fr ? doc.employeesLabel_fr : doc.employeesLabel_ar;
  const dir = fr ? 'ltr' : 'rtl';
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
        <th>${esc(L.payMode)}</th>
        <th>${esc(L.account)}</th>
        <th>${esc(L.matricule)}</th>
      </tr>
    </thead>
    <tbody>`;
        }
        body += `<tr>
        <td class="n" dir="ltr">${r.lineNo}</td>
        <td>${esc(r.lastName)}</td>
        <td>${esc(r.firstName)}</td>
        <td class="pay" dir="ltr">${esc(r.payMode)}</td>
        <td class="acc" dir="ltr">${esc(r.account)}</td>
        <td class="mat" dir="ltr">${esc(r.matricule)}</td>
      </tr>`;
      }
      closeTable();
      return `<div class="page${last ? '' : ' break'}">
  <header class="hdr">
    <div class="rep">${esc(republicAr)}</div>
    <div class="rep-fr" dir="ltr">${esc(republicFr)}</div>
    <div class="side">${esc(ministry)}<br/>${esc(direction)}<br/>${esc(office)}</div>
    <div class="ord">${esc(L.ordonnateur)} : <span dir="ltr">${esc(doc.ordonnateurCode)}</span></div>
    <div class="title">${esc(L.title)}</div>
    <div class="sub">${esc(L.byGrade)}</div>
  </header>
  <div class="meta">${esc(employees)}</div>
  ${body}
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
.hdr { margin-bottom: 1.5mm; }
.hdr .rep { text-align: center; font-size: 13pt; font-weight: 800; }
.hdr .rep-fr { text-align: center; font-size: 9.5pt; font-weight: 700; margin-top: 0.4mm; letter-spacing: 0.02em; }
.hdr .side { font-size: 9.5pt; font-weight: 700; margin-top: 1.2mm; text-align: ${fr ? 'left' : 'right'}; line-height: 1.35; }
.hdr .ord { font-size: 10pt; font-weight: 700; margin-top: 1mm; text-align: ${fr ? 'left' : 'right'}; }
.hdr .title { text-align: center; font-size: 12pt; font-weight: 800; margin-top: 1.4mm; }
.hdr .sub { text-align: center; font-size: 9.5pt; margin-top: 0.4mm; }
.meta { margin: 1mm 0 2mm; font-size: 9.5pt; font-weight: 700; text-align: ${fr ? 'left' : 'right'}; }
.grade { margin-bottom: 2.2mm; }
.grade-hdr { margin: 1mm 0; font-size: 10pt; }
.grade-hdr .lab { margin-inline-end: 2mm; }
table { width: 100%; border-collapse: collapse; font-size: 9.5pt; }
th, td { border: 1px solid #333; padding: 0.8mm 1.3mm; }
th { background: #f2f2f2; font-weight: 700; font-size: 9pt; }
td.n { text-align: center; width: 12mm; }
td.acc, td.mat, td.pay { text-align: center; font-variant-numeric: tabular-nums; }
td.pay { width: 18mm; font-weight: 700; }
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
