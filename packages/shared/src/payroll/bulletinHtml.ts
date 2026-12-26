/**
 * HTML/CSS for بيان الراتب / Fiche de Paie (paie_print.fr3).
 * Sized for one A4 page (~8–11pt body).
 */
import type { BulletinDocument } from './bulletin';
import { BULLETIN_AR, BULLETIN_FR, bulletinLabels } from './bulletinFr3';
import type { DocumentLocale } from './decompteHtml';
import { printMaritalLabel } from './printIdentity';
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
  return n.toLocaleString('fr-DZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function dash(v: string | number | null | undefined): string {
  if (v === null || v === undefined || v === '') return '';
  return esc(String(v));
}

function ltr(v: string | number | null | undefined): string {
  const text = dash(v);
  return text ? `<span dir="ltr">${text}</span>` : '';
}

function postePointsLabel(points: number | null | undefined): string {
  if (points == null || !Number.isFinite(points) || points <= 0) return '';
  return ltr(points);
}

function docPageHtml(doc: BulletinDocument, locale: DocumentLocale, pageBreak: boolean): string {
  const fr = locale === 'fr';
  const L = bulletinLabels(locale);
  const period = fr ? doc.periodLabel_fr : doc.periodLabel_ar;
  const emp = doc.employee;

  const rows = doc.lines
    .map((l) => {
      const label = fr ? l.label_fr : l.label_ar;
      const amt = fmtDa(l.amount);
      const cls =
        l.kind === 'net' ? 'net' : l.kind === 'total' ? 'tot' : l.kind === 'deduction' ? 'ded' : 'earn';
      return `<tr class="${cls}"><td class="lab">${esc(label)}</td><td class="num">${esc(amt)}</td></tr>`;
    })
    .join('\n');

  const republic = fr ? doc.org.republic_fr : doc.org.republic_ar;
  const ministry = fr ? doc.org.ministry_fr : doc.org.ministry_ar;
  const direction = fr ? doc.org.direction_fr : doc.org.direction_ar;
  const office = fr ? doc.org.office_fr : doc.org.office_ar;
  const office2 = fr ? doc.org.office_secondary_fr : doc.org.office_secondary_ar;
  const placeLabel = fr
    ? `${doc.org.place_fr} le :`
    : `: ${doc.org.place_ar} في`;
  const remark =
    fr && 'remark' in BULLETIN_FR
      ? `<div class="remark">${esc(BULLETIN_FR.remark)}</div>`
      : '';

  return `<section class="page${pageBreak ? ' break' : ''}">
  <header class="hdr">
    <div class="rep">${esc(republic)}</div>
    <div class="min">${esc(ministry)}</div>
    <div class="dir">${esc(direction)}</div>
    <div class="off">${esc(office)}<br/>${esc(office2)}</div>
  </header>
  <h1 class="title">${esc(L.title)}</h1>
  <div class="period">${esc(period)}</div>

  <table class="emp">
    <tr>
      <td class="el">${esc(L.monsieur)}</td>
      <td class="ev name">${dash(emp.fullName)}</td>
      <td class="el">${esc(L.matricule)}</td>
      <td class="ev">${dash(emp.matricule)}</td>
    </tr>
    <tr>
      <td class="el">${esc(L.marital)}</td>
      <td class="ev">${dash(printMaritalLabel(emp.maritalStatus, locale))}</td>
      <td class="el">${esc(L.childrenCount)}</td>
      <td class="ev">${ltr(emp.childrenCount)}</td>
    </tr>
    <tr>
      <td class="el">${esc(L.grade)}</td>
      <td class="ev">${dash(emp.gradeLabel)}</td>
      <td class="el">${esc(L.catIndex)}</td>
      <td class="ev">${
        emp.categoryNo == null && emp.baseIndex == null
          ? ''
          : `<span dir="ltr">${dash(emp.categoryNo)}${emp.baseIndex != null ? ` / ${dash(emp.baseIndex)}` : ''}</span>`
      }</td>
    </tr>
    <tr>
      <td class="el">${esc(L.posteSup)}</td>
      <td class="ev">${dash(emp.posteLabel)}</td>
      <td class="el">${esc(L.indexPoints)}</td>
      <td class="ev">${postePointsLabel(emp.postePoints)}</td>
    </tr>
    <tr>
      <td class="el">${esc(L.echelon)}</td>
      <td class="ev">${ltr(emp.echelon)}</td>
      <td class="el">${esc(L.indexPoints)}</td>
      <td class="ev">${ltr(emp.echelonIndex)}</td>
    </tr>
    <tr>
      <td class="el">${esc(L.paymentMode)}</td>
      <td class="ev">${dash(emp.paymentMethod)}</td>
      <td class="el">${esc(L.accountNo)}</td>
      <td class="ev">${ltr(emp.bankAccount)}</td>
    </tr>
  </table>

  <div class="section-bar">
    <span class="sec-title">${esc(L.sectionEarnings)}</span>
    <span class="sec-mois">${esc(L.monthCol)}</span>
  </div>

  <table class="grid">
    <tbody>${rows}</tbody>
  </table>

  ${remark}
  <footer class="foot">
    <div>${esc(placeLabel)} ....../....../${doc.year}</div>
    <div>${esc(L.director)}</div>
  </footer>
</section>`;
}

const PRINT_CSS = `
${pageGeometryCss('a4-portrait')}
* { box-sizing: border-box; }
html, body {
  margin: 0; padding: 0; color: #000; background: #fff;
  font-family: Arial, Helvetica, sans-serif; font-size: 8.5pt;
  -webkit-print-color-adjust: exact; print-color-adjust: exact;
}
.page { max-width: none; }
.page.break { page-break-before: always; break-before: page; }

.hdr { text-align: center; margin: 0 0 1.5mm; line-height: 1.2; }
.hdr .rep { font-size: calc(12pt + 4px); font-weight: 700; }
.hdr .min, .hdr .dir, .hdr .off { font-size: 8.5pt; font-weight: 700; margin-top: 0.4mm; }

.title {
  text-align: center; font-size: 18pt; font-weight: 700;
  margin: 2mm 0 1mm; line-height: 1.1;
}
.period { text-align: center; font-size: 14pt; font-weight: 700; margin-bottom: 2mm; }

table.emp {
  width: 100%; border-collapse: collapse;
  font-size: 8pt; font-weight: 700; margin-bottom: 2mm;
}
table.emp td { padding: 0.6mm 1mm; vertical-align: bottom; }
table.emp .el { white-space: nowrap; width: 1%; }
table.emp .ev { border-bottom: 1px solid #222; min-width: 18mm; padding-bottom: 0.3mm; }
table.emp .ev.name { min-width: 36mm; }
html[dir="rtl"] table.emp .el, html[dir="rtl"] table.emp .ev { text-align: right; }
html[dir="ltr"] table.emp .el, html[dir="ltr"] table.emp .ev { text-align: left; }

.section-bar {
  display: flex; align-items: stretch; gap: 0; margin-bottom: 1mm;
  border: 1px solid #000;
}
.sec-title {
  flex: 1; text-align: center; font-size: 12pt; font-weight: 700;
  padding: 2mm; background: #eee;
}
.sec-mois {
  width: 28mm; text-align: center; font-size: 12pt; font-weight: 700;
  padding: 2mm; border-inline-start: 1px solid #000; background: #eee;
}

table.grid {
  width: 100%; border-collapse: collapse; border: 1px solid #000;
  table-layout: fixed;
}
table.grid td {
  border: 1px solid #333; padding: 1mm 1.5mm;
  font-size: 8.5pt; font-weight: 700; vertical-align: middle;
}
table.grid td.lab { width: auto; }
table.grid td.num {
  width: 32mm; font-variant-numeric: tabular-nums;
  font-family: Arial, monospace; white-space: nowrap;
  text-align: center;
}
html[dir="rtl"] td.lab { text-align: right; }
html[dir="ltr"] td.lab { text-align: left; }
tr.tot td { background: #f0f0f0; font-size: 9.5pt; }
tr.net td { background: #e8e8e8; font-size: 12pt; padding: 1.8mm 1.5mm; }

.remark { margin-top: 2mm; font-size: 8pt; font-weight: 700; }
.foot {
  /* Keep tight — @page bottom already holds the page number; large gap spills to page 2. */
  margin-top: 4mm; display: flex; justify-content: space-between;
  font-size: 10pt; font-weight: 700;
  page-break-inside: avoid;
  break-inside: avoid;
}
tr.net, tr.tot {
  page-break-inside: avoid;
  break-inside: avoid;
}
@media print { .page { max-width: none; } }
`;

export function buildBulletinHtml(
  docs: BulletinDocument | BulletinDocument[],
  locale: DocumentLocale = 'ar',
): string {
  const list = Array.isArray(docs) ? docs : [docs];
  const fr = locale === 'fr';
  const title = fr ? BULLETIN_FR.title : BULLETIN_AR.title;
  const pages = list.map((d, i) => docPageHtml(d, locale, i > 0)).join('\n');

  return `<!DOCTYPE html>
<html lang="${fr ? 'fr' : 'ar'}" dir="${fr ? 'ltr' : 'rtl'}">
<head>
  <meta charset="utf-8" />
  <title>${esc(title)}</title>
  <style>${PRINT_CSS}</style>
</head>
<body>
${printPaperHintHtml(locale, 'a4-portrait')}
${pages}
</body>
</html>`;
}
