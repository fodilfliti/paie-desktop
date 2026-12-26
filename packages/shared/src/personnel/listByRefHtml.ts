/**
 * HTML for r_service / r_grade / r_ps — A4 portrait, paginated.
 */
import type { ListByRefDocument, ListByRefRow } from './listByRef';
import {
  listByRefFilterCaption,
  listByRefLabels,
  listByRefSubtitle,
} from './listByRef';
import type { DocumentLocale } from '../payroll/decompteHtml';
import { pageGeometryCss, printPaperHintHtml } from '../print/pageGeometry';
import {
  PERSONNEL_LIST_ROWS_PER_PAGE_FILTER,
  chunkPersonnelListRows,
  personnelListPageClass,
} from './personnelListPages';

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function rowHtml(r: ListByRefRow): string {
  return `<tr>
      <td class="n">${r.lineNo}</td>
      <td>${esc(r.lastName)}</td>
      <td>${esc(r.firstName)}</td>
      <td>${esc(r.serviceLabel)}</td>
      <td class="d">${esc(r.hireDate)}</td>
    </tr>`;
}

export function buildListByRefHtml(
  doc: ListByRefDocument,
  locale: DocumentLocale = 'ar',
): string {
  const fr = locale === 'fr';
  const L = listByRefLabels(locale);
  const republic = fr ? doc.org.republic_fr : doc.org.republic_ar;
  const ministry = fr ? doc.org.ministry_fr : doc.org.ministry_ar;
  const office = fr ? doc.org.office_fr : doc.org.office_ar;
  const place = fr ? doc.org.place_fr : doc.org.place_ar;
  const dir = fr ? 'ltr' : 'rtl';
  const filterCap = listByRefFilterCaption(doc.kind, locale);
  const pages = chunkPersonnelListRows(doc.rows, PERSONNEL_LIST_ROWS_PER_PAGE_FILTER);

  const thead = `<thead>
      <tr>
        <th>${esc(L.lineNo)}</th>
        <th>${esc(L.lastName)}</th>
        <th>${esc(L.firstName)}</th>
        <th>${esc(L.service)}</th>
        <th>${esc(L.hireDate)}</th>
      </tr>
    </thead>`;

  const pagesHtml = pages
    .map((chunk, i) => {
      const last = i === pages.length - 1;
      return `<div class="${personnelListPageClass(last)}">
  <header class="hdr">
    <div class="rep">${esc(republic)}</div>
    <div class="org">${esc(ministry)}\n${esc(office)}\n${esc(place)}</div>
    <div class="title">${esc(L.title)}</div>
    <div class="sub">${esc(listByRefSubtitle(doc.kind, locale))}</div>
  </header>
  <div class="filter">${esc(filterCap)} : ${esc(doc.filterLabel)}</div>
  <table>
    ${thead}
    <tbody>${chunk.map(rowHtml).join('\n')}</tbody>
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
${pageGeometryCss('a4-portrait')}
* { box-sizing: border-box; }
body { margin: 0; font-family: Arial, "Noto Naskh Arabic", sans-serif; font-size: 11pt; color: #111; }
.hdr { text-align: center; margin-bottom: 4mm; }
.hdr .rep { font-size: 16pt; font-weight: 700; }
.hdr .org { font-size: 12pt; font-weight: 700; margin-top: 2mm; white-space: pre-line; }
.hdr .title { font-size: 14pt; font-weight: 800; margin-top: 4mm; text-decoration: underline; }
.hdr .sub { margin-top: 2mm; font-weight: 700; }
.filter { margin: 3mm 0; font-weight: 700; }
table { width: 100%; border-collapse: collapse; font-size: 9.5pt; }
th, td { border: 1px solid #333; padding: 1.5mm; }
th { background: #f2f2f2; font-weight: 700; }
td.n, td.d { text-align: center; }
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
