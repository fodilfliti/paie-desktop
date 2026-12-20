/**
 * HTML — بيان مساهمة ضمان 25% multi-hawala, A4 portrait.
 */
import type { TresorCnas25Document } from './tresorCnas25Recap';
import { tresorCnas25Labels } from './tresorCnas25Recap';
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

export function buildTresorCnas25Html(
  doc: TresorCnas25Document,
  locale: DocumentLocale = 'ar',
): string {
  const fr = locale === 'fr';
  const L = tresorCnas25Labels(locale);
  const ministry = fr ? doc.org.ministry_fr : doc.org.ministry_ar;
  const office = fr ? doc.org.office_fr : doc.org.office_ar;
  const place = fr ? doc.org.place_fr : doc.org.place_ar;
  const title = fr ? doc.title_fr : doc.title_ar;
  const words = fr ? doc.amountInWords_fr : doc.amountInWords_ar;

  const rows = doc.lines
    .map(
      (r) => `<tr>
      <td class="acc">${esc(fr ? r.paymentAccount_fr : r.paymentAccount_ar)}</td>
      <td class="lab">${esc(fr ? r.label_fr : r.label_ar)}</td>
      <td class="n">${r.headcount}</td>
      <td class="num">${esc(fmtDa(r.gross))}</td>
      <td class="num">${esc(fmtDa(r.patronal))}</td>
      <td class="haw">${esc(r.hawalaNo)}</td>
    </tr>`,
    )
    .join('\n');

  const CSS = `
${pageGeometryCss('a4-portrait')}
* { box-sizing: border-box; }
body { margin: 0; font-family: Arial, Tahoma, sans-serif; font-size: 9pt; }
.page { direction: rtl; padding: 4mm; }
.lang-fr .page { direction: ltr; }
.hdr { text-align: center; font-weight: 700; line-height: 1.35; }
.hdr .republic { font-size: calc(11pt + 4px); }
.hdr .republic-fr { font-size: calc(9pt + 4px); letter-spacing: 0.02em; }
.title { text-align: center; font-size: 12pt; margin: 8px 0 4px; font-weight: 700; }
.sub { text-align: center; font-size: 8pt; font-weight: 600; margin-bottom: 8px; }
.meta { display: grid; grid-template-columns: repeat(4, 1fr); gap: 0; margin-bottom: 8px; }
.meta .box { border: 1px solid #000; margin: -1px 0 0 -1px; padding: 4px; text-align: center; }
.meta .lab { font-weight: 700; font-size: 7pt; }
table.body { width: 100%; border-collapse: collapse; font-size: 9.5pt; }
table.body th, table.body td { border: 1px solid #000; padding: 3px 4px; }
table.body th { text-align: center; }
td.num { text-align: center; font-variant-numeric: tabular-nums; font-size: 10pt; font-weight: 600; }
td.n, td.haw { text-align: center; font-weight: 700; }
td.acc, td.lab { text-align: right; font-size: 10pt; font-weight: 600; }
.lang-fr td.acc, .lang-fr td.lab { text-align: left; }
tr.tot td { font-weight: 700; }
.foot { margin-top: 12px; font-weight: 700; }
${AMOUNT_WORDS_CSS}
`;

  return `<!DOCTYPE html>
<html lang="${locale}" dir="${locale === 'fr' ? 'ltr' : 'rtl'}">
<head>
<meta charset="utf-8"/>
<title>${esc(title)}</title>
<style>${CSS}</style>
</head>
<body class="${fr ? 'lang-fr' : ''}">
<section class="page">
  <header class="hdr">
    ${tresorRepublicHeaderHtml(doc.org)}
    <div>${esc(ministry)}</div>
    <div>${esc(place)}</div>
    <div>${esc(office)}</div>
  </header>
  <div class="title">${esc(title)}</div>
  <div class="sub">${esc(L.titleSub)} — ${locale === 'fr' ? payrollMonthNameFr(doc.month) : payrollMonthNameAr(doc.month)} ${doc.year}</div>
  <div class="meta">
    <div class="box"><span class="lab">${esc(L.parentHawala)}</span><br/><strong>${esc(doc.parentHawalaNo)}</strong></div>
    <div class="box"><span class="lab">${esc(L.mandatDate)}</span><br/><strong>${esc(doc.mandatDate)}</strong></div>
    <div class="box"><span class="lab">${esc(L.ordonnateur)}</span><br/><strong>${esc(doc.ordonnateurCode)}</strong></div>
    <div class="box"><span class="lab">${esc(L.fiscalYear)}</span><br/><strong>${doc.year}</strong></div>
  </div>
  <table class="body">
    <thead>
      <tr>
        <th>${esc(L.paymentAccount)}</th>
        <th>${esc(L.designation)}</th>
        <th>${esc(L.headcount)}</th>
        <th>${esc(L.gross)}</th>
        <th>${esc(L.patronal)}</th>
        <th>${esc(L.childHawala)}</th>
      </tr>
    </thead>
    <tbody>
      ${rows}
      <tr class="tot">
        <td colspan="4">${esc(L.total)}</td>
        <td class="num">${esc(fmtDa(doc.totalPatronal))}</td>
        <td class="haw">${esc(doc.parentHawalaNo)}</td>
      </tr>
    </tbody>
  </table>
  <footer class="foot">
    ${amountWordsLineHtml(L.amountWordsPrefix, words, fr ? 'fr' : 'ar', esc)}
  </footer>
</section>
</body>
</html>`;
}
