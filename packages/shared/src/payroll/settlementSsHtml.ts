/**
 * HTML for settlement SS recap (QReport0741NV) — A4 portrait.
 */
import type { SettlementSsDocument } from './settlementSs';
import { settlementSsLabels } from './settlementSs';
import type { DocumentLocale } from './decompteHtml';
import { AMOUNT_WORDS_CSS, amountWordsLineHtml } from './amountWordsLine';
import { pageGeometryCss, printPaperHintHtml } from '../print/pageGeometry';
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
  doc: SettlementSsDocument,
  locale: DocumentLocale,
  pageBreak: boolean,
): string {
  const fr = locale === 'fr';
  const L = settlementSsLabels(locale);
  const republic = fr ? doc.org.republic_fr : doc.org.republic_ar;
  const ministry = fr ? doc.org.ministry_fr : doc.org.ministry_ar;
  const office = fr ? doc.org.office_fr : doc.org.office_ar;
  const place = fr ? doc.org.place_fr : doc.org.place_ar;
  const employees = fr ? doc.employeesLabel_fr : doc.employeesLabel_ar;
  const mode = fr ? doc.paymentMode_fr : doc.paymentMode_ar;
  const words = fr ? doc.amountInWords_fr : doc.amountInWords_ar;
  const period = `${locale === 'fr' ? payrollMonthNameFr(doc.month) : payrollMonthNameAr(doc.month)} ${doc.year}`;

  return `<section class="page${pageBreak ? ' break' : ''}">
  <header class="hdr">
    <div>${esc(republic)}</div>
    <div>${esc(ministry)}</div>
    <div>${esc(office)}</div>
    <div class="wilaya">${esc(place)}</div>
  </header>
  <h1>${esc(L.title)}</h1>
  <div class="sub">${esc(L.subtitle)}</div>
  <div class="meta">
    <div><strong>${esc(employees)}</strong></div>
    <div><strong>${esc(mode)}</strong></div>
    <div><span class="lab">${esc(L.period)}</span> <strong>${esc(period)}</strong></div>
    <div><strong>${esc(doc.ordonnateurCode)}</strong></div>
    <div>${esc(doc.printDate)}</div>
  </div>
  <div class="amounts">
    <div class="row"><span>${esc(L.headcount)}</span><strong>${doc.headcount}</strong></div>
    <div class="row"><span>${esc(L.ssAmount)}</span><strong>${esc(fmtDa(doc.ss))}</strong></div>
    <div class="row"><span>${esc(L.employerShare)}</span><strong>${esc(fmtDa(doc.patronal))}</strong></div>
    <div class="row tot"><span>${esc(L.total)}</span><strong>${esc(fmtDa(doc.total))}</strong></div>
    ${amountWordsLineHtml(L.amountInWordsPrefix, words, fr ? 'fr' : 'ar', esc)}
  </div>
  <footer class="foot">
    <div class="stamp" aria-hidden="true"></div>
  </footer>
</section>`;
}

export function buildSettlementSsHtml(
  docs: SettlementSsDocument | SettlementSsDocument[],
  locale: DocumentLocale = 'ar',
): string {
  const list = Array.isArray(docs) ? docs : [docs];
  const dir = locale === 'ar' ? 'rtl' : 'ltr';
  const pages = list.map((d, i) => docPageHtml(d, locale, i > 0)).join('\n');
  return `<!DOCTYPE html>
<html lang="${locale}" dir="${dir}">
<head>
<meta charset="utf-8"/>
<title>${locale === 'fr' ? 'SS décomptes' : 'ضمان اجتماعي — تسوية'}</title>
<style>
${pageGeometryCss('a4-portrait')}
* { box-sizing: border-box; }
body { margin: 0; font-family: Arial, "Segoe UI", Tahoma, sans-serif; font-size: 11pt; color: #000; }
.page { max-width: 190mm; margin: 0 auto; padding: 4mm; min-height: 240mm; }
.page.break { page-break-before: always; }
.hdr { margin-bottom: 4mm; line-height: 1.35; }
.wilaya { font-weight: 700; margin-top: 2mm; }
h1 { margin: 0; font-size: 16pt; text-align: center; }
.sub { text-align: center; margin-bottom: 4mm; color: #333; }
.meta {
  display: flex; flex-wrap: wrap; gap: 3mm 8mm;
  border: 1px solid #222; padding: 2mm 3mm; margin-bottom: 6mm;
}
.meta .lab { color: #444; margin-inline-end: 2mm; }
.amounts { border: 1px solid #222; padding: 4mm; }
.row { display: flex; justify-content: space-between; margin: 2mm 0; }
.row.tot { font-size: 12pt; font-weight: 700; border-top: 1px solid #222; padding-top: 2mm; margin-top: 3mm; }
.foot { margin-top: 12mm; }
.foot .stamp { min-width: 45mm; min-height: 22mm; margin-inline-start: auto; }
${AMOUNT_WORDS_CSS}
</style>
</head>
<body>
${pages}
</body>
</html>`;
}
