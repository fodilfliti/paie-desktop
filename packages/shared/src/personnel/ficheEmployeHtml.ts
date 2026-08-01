/**
 * HTML for r_employe — A4 portrait employee card.
 */
import type { FicheEmployeDocument } from './ficheEmploye';
import { ficheEmployeLabels } from './ficheEmploye';
import type { DocumentLocale } from '../payroll/decompteHtml';
import { pageGeometryCss, printPaperHintHtml } from '../print/pageGeometry';

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildFicheEmployeHtml(
  doc: FicheEmployeDocument,
  locale: DocumentLocale = 'ar',
): string {
  const fr = locale === 'fr';
  const L = ficheEmployeLabels(locale);
  const f = doc.fields;
  const republic = fr ? doc.org.republic_fr : doc.org.republic_ar;
  const ministry = fr ? doc.org.ministry_fr : doc.org.ministry_ar;
  const office = fr ? doc.org.office_fr : doc.org.office_ar;
  const place = fr ? doc.org.place_fr : doc.org.place_ar;
  const dir = fr ? 'ltr' : 'rtl';

  const rows: [string, string][] = [
    [L.matricule, f.matricule],
    [L.lastNameAr, f.lastNameAr],
    [L.firstNameAr, f.firstNameAr],
    [L.lastNameFr, f.lastNameFr],
    [L.firstNameFr, f.firstNameFr],
    [L.nin, f.nin],
    [L.birthDate, f.birthDate],
    [L.birthPlace, f.birthPlace],
    [L.address, f.address],
    [L.phone, f.phone],
    [L.cnas, f.cnas],
    [L.hireDate, f.hireDate],
    [L.employmentType, f.employmentType],
    [L.status, f.statusCode],
    [L.filiere, f.filiere],
    [L.service, f.serviceLabel],
    [L.grade, f.gradeLabel],
    [L.category, f.categoryNo],
    [L.echelon, f.echelon],
    [L.baseIndex, f.baseIndex],
    [L.marital, f.maritalStatus],
    [L.children, f.childrenCount],
  ];

  const body = rows
    .map(
      ([lab, val]) =>
        `<tr><th>${esc(lab)}</th><td>${esc(val || '—')}</td></tr>`,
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
.hdr .rep { font-size: 16pt; font-weight: 700; }
.hdr .org { font-size: 12pt; font-weight: 700; margin-top: 2mm; white-space: pre-line; }
.hdr .title { font-size: 15pt; font-weight: 800; margin-top: 4mm; text-decoration: underline; }
.meta { text-align: ${fr ? 'right' : 'left'}; margin-bottom: 3mm; font-size: 10pt; }
table { width: 100%; border-collapse: collapse; }
th, td { border: 1px solid #333; padding: 2mm 3mm; vertical-align: top; }
th { width: 38%; background: #f5f5f5; font-weight: 700; text-align: ${fr ? 'left' : 'right'}; }
</style>
</head>
<body>
  <header class="hdr">
    <div class="rep">${esc(republic)}</div>
    <div class="org">${esc(ministry)}\n${esc(office)}\n${esc(place)}</div>
    <div class="title">${esc(L.title)}</div>
  </header>
  <div class="meta">${esc(doc.printDate)}</div>
  <table>${body}</table>
</body>
</html>`;
}
