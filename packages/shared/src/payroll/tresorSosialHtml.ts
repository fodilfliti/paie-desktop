/**
 * HTML — مساهمة الخدمات الاجتماعية (SOSIAL), A4 portrait.
 */
import type { TresorSosialDocument } from './tresorSosial';
import { tresorSosialLabels } from './tresorSosial';
import type { DocumentLocale } from './decompteHtml';
import { AMOUNT_WORDS_CSS, amountWordsLineHtml } from './amountWordsLine';
import { pageGeometryCss } from '../print/pageGeometry';
import { tresorRepublicHeaderHtml } from './tresorFormHeaderHtml';
import { payrollMonthNameAr, payrollMonthNameFr } from './payrollMonthNames';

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

function docPageHtml(
  doc: TresorSosialDocument,
  locale: DocumentLocale,
  pageBreak: boolean,
): string {
  const fr = locale === 'fr';
  const L = tresorSosialLabels(locale);
  const ministry = fr ? doc.org.ministry_fr : doc.org.ministry_ar;
  const office = fr ? doc.org.office_fr : doc.org.office_ar;
  const place = fr ? doc.org.place_fr : doc.org.place_ar;
  const committee = fr ? doc.committee_fr : doc.committee_ar;
  const employees = fr ? doc.employeesLabel_fr : doc.employeesLabel_ar;
  const subject = fr ? doc.subject_fr : doc.subject_ar;
  const words = fr ? doc.amountInWords_fr : doc.amountInWords_ar;

  const rows = doc.rows
    .map(
      (r) => `<tr>
      <td class="n">${r.lineNo}</td>
      <td class="name">${esc(r.fullName)}</td>
      <td class="idx">${esc(r.indexNo)}</td>
      <td class="num">${esc(fmtDa(r.amount))}</td>
    </tr>`,
    )
    .join('\n');

  return `<section class="page${pageBreak ? ' break' : ''}">
  <header class="hdr">
    ${tresorRepublicHeaderHtml(doc.org)}
    <div>${esc(ministry)}</div>
    <div>${esc(place)}</div>
    <div>${esc(office)}</div>
  </header>
  <h1 class="title">${esc(L.title)}</h1>
  <div class="sub">${esc(L.titleSub)}</div>
  <div class="committee">${esc(committee)}</div>
  <div class="meta">
    <div class="box"><span class="lab">${esc(L.mandatNo)}</span><br/><strong>${esc(doc.mandatNo)}</strong></div>
    <div class="box"><span class="lab">${esc(L.mandatDate)}</span><br/><strong>${esc(doc.mandatDate)}</strong></div>
    <div class="box"><span class="lab">${esc(L.employeesSection)}</span><br/><strong>${esc(employees)}</strong></div>
    <div class="box"><span class="lab">${esc(L.ordonnateur)}</span><br/><strong>${esc(doc.ordonnateurCode)}</strong></div>
    <div class="box"><span class="lab">${esc(L.fiscalYear)}</span><br/><strong>${doc.year}</strong></div>
    <div class="box wide"><span class="lab">${esc(L.subject)}</span><br/><strong>${esc(subject)} — ${locale === 'fr' ? payrollMonthNameFr(doc.month) : payrollMonthNameAr(doc.month)} ${doc.year}</strong></div>
  </div>
  <table class="body">
    <thead>
      <tr>
        <th>#</th>
        <th>${esc(L.name)}</th>
        <th>${esc(L.indexNo)}</th>
        <th>${esc(L.amount)}</th>
      </tr>
    </thead>
    <tbody>
      ${rows || `<tr><td colspan="4" class="empty">—</td></tr>`}
      <tr class="tot">
        <td colspan="3">${esc(L.total)}</td>
        <td class="num">${esc(fmtDa(doc.total))}</td>
      </tr>
    </tbody>
  </table>
  <footer class="foot">
    ${amountWordsLineHtml(L.amountWordsPrefix, words, fr ? 'fr' : 'ar', esc)}
  </footer>
</section>`;
}

const CSS = `
${pageGeometryCss('a4-portrait')}
* { box-sizing: border-box; }
body { margin: 0; font-family: Arial, Tahoma, sans-serif; font-size: 9pt; }
.page { direction: rtl; }
.page.break { page-break-after: always; break-after: page; }
.lang-fr .page { direction: ltr; }
.hdr { text-align: center; font-weight: 700; line-height: 1.35; margin-bottom: 6px; }
.hdr .republic { font-size: calc(11pt + 4px); }
.hdr .republic-fr { font-size: calc(9pt + 4px); letter-spacing: 0.02em; }
.title { text-align: center; font-size: 13pt; margin: 4px 0; }
.sub { text-align: center; font-size: 8pt; font-weight: 600; }
.committee { text-align: center; font-weight: 700; margin: 6px 0 8px; font-size: 9pt; }
.meta { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0; margin-bottom: 6px; }
.meta .box { border: 1px solid #000; margin: -1px 0 0 -1px; padding: 4px; text-align: center; font-size: 8pt; }
.meta .box.wide { grid-column: span 3; }
.meta .lab { font-weight: 700; font-size: 7pt; }
table.body { width: 100%; border-collapse: collapse; font-size: 9.5pt; }
table.body th, table.body td { border: 1px solid #000; padding: 3px 4px; }
table.body th { text-align: center; }
td.num { text-align: center; font-variant-numeric: tabular-nums; font-size: 10pt; font-weight: 600; }
td.n, td.idx { text-align: center; }
td.name { text-align: right; font-size: 10pt; font-weight: 600; }
.lang-fr td.name { text-align: left; }
tr.tot td { font-weight: 700; }
.foot { margin-top: 10px; font-weight: 700; }
${AMOUNT_WORDS_CSS}
`;

export function buildTresorSosialHtml(
  docs: TresorSosialDocument[],
  locale: DocumentLocale = 'ar',
): string {
  if (docs.length === 0) return '';
  const pages = docs
    .map((d, i) => docPageHtml(d, locale, i < docs.length - 1))
    .join('\n');
  const langClass = locale === 'fr' ? ' lang-fr' : '';
  return `<!DOCTYPE html>
<html lang="${locale}" dir="${locale === 'fr' ? 'ltr' : 'rtl'}">
<head>
<meta charset="utf-8"/>
<title>${locale === 'fr' ? 'Œuvres sociales' : 'الخدمات الاجتماعية'}</title>
<style>${CSS}</style>
</head>
<body class="${langClass.trim()}">
${pages}
</body>
</html>`;
}
