/**
 * HTML for selective 0711NV / 0711NVV aggregate recaps — A4 portrait.
 */
import type { Settlement0711Document } from './settlement0711';
import { settlement0711Labels } from './settlement0711';
import type { DocumentLocale } from './decompteHtml';
import { pageGeometryCss, printPaperHintHtml } from '../print/pageGeometry';
import { payrollMonthNameAr, payrollMonthNameFr } from './payrollMonthNames';
import { AMOUNT_WORDS_CSS, amountWordsLineHtml } from './amountWordsLine';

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
  doc: Settlement0711Document,
  locale: DocumentLocale,
  pageBreak: boolean,
): string {
  const fr = locale === 'fr';
  const L = settlement0711Labels(locale);
  const republic = fr ? doc.org.republic_fr : doc.org.republic_ar;
  const ministry = fr ? doc.org.ministry_fr : doc.org.ministry_ar;
  const office = fr ? doc.org.office_fr : doc.org.office_ar;
  const place = fr ? doc.org.place_fr : doc.org.place_ar;
  const employees = fr ? doc.employeesLabel_fr : doc.employeesLabel_ar;
  const mode = fr ? doc.paymentMode_fr : doc.paymentMode_ar;
  const motif = fr ? doc.motifLabel_fr : doc.motifLabel_ar;
  const words = fr ? doc.amountInWords_fr : doc.amountInWords_ar;
  const title = doc.variant === '0711NVV' ? L.titleNvv : L.titleNv;
  const period = `${locale === 'fr' ? payrollMonthNameFr(doc.month) : payrollMonthNameAr(doc.month)} ${doc.year}`;
  const t = doc.totals;

  return `<section class="page${pageBreak ? ' break' : ''}">
  <header class="hdr">
    <div>${esc(republic)}</div>
    <div>${esc(ministry)}</div>
    <div>${esc(office)}</div>
    <div class="wilaya">${esc(place)}</div>
  </header>
  <h1>${esc(title)}</h1>
  <div class="sub">${esc(L.subtitle)}</div>
  <div class="meta">
    <div><span class="lab">${esc(L.period)}</span> <strong>${esc(period)}</strong></div>
    <div><strong>${esc(employees)}</strong></div>
    <div><strong>${esc(mode)}</strong></div>
    <div><span class="lab">${esc(L.bordereau)}</span> <strong>${esc(doc.bordereau)}</strong></div>
    <div><strong>${esc(motif)}</strong> <span class="bud">${esc(doc.budgetCode)}</span></div>
    <div><strong>${esc(doc.ordonnateurCode)}</strong></div>
    <div>${esc(doc.printDate)}</div>
  </div>
  <div class="amounts">
    <div class="row"><span>${esc(L.headcount)}</span><strong>${doc.headcount}</strong></div>
    <div class="row"><span>${esc(L.base)}</span><strong>${esc(fmtDa(t.base))}</strong></div>
    <div class="row"><span>${esc(L.montant)}</span><strong>${esc(fmtDa(t.montant))}</strong></div>
    <div class="row"><span>${esc(L.ss)}</span><strong>${esc(fmtDa(t.ss))}</strong></div>
    <div class="row"><span>${esc(L.irg)}</span><strong>${esc(fmtDa(t.irg))}</strong></div>
    <div class="row ifr"><span>${esc(L.ifr)} (${esc(motif)})</span><strong>${esc(fmtDa(t.ifr))}</strong></div>
    <div class="row tot"><span>${esc(L.net)}</span><strong>${esc(fmtDa(t.net))}</strong></div>
    ${amountWordsLineHtml(
      locale === 'fr' ? 'Arrêté à :' : ': يحدد المبلغ ب',
      words,
      fr ? 'fr' : 'ar',
      esc,
    )}
  </div>
  <footer class="foot">
    <div class="stamp" aria-hidden="true"></div>
  </footer>
</section>`;
}

export function buildSettlement0711Html(
  docs: Settlement0711Document | Settlement0711Document[],
  locale: DocumentLocale = 'ar',
): string {
  const list = Array.isArray(docs) ? docs : [docs];
  const dir = locale === 'ar' ? 'rtl' : 'ltr';
  const pages = list.map((d, i) => docPageHtml(d, locale, i > 0)).join('\n');
  return `<!DOCTYPE html>
<html lang="${locale}" dir="${dir}">
<head>
<meta charset="utf-8"/>
<title>${locale === 'fr' ? '0711NV décomptes' : '0711NV تسوية'}</title>
<style>
${pageGeometryCss('a4-portrait')}
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: "Times New Roman", "Noto Naskh Arabic", serif;
  font-size: 11pt;
  color: #111;
}
.page { padding: 4mm 6mm; max-width: 180mm; margin: 0 auto; }
.page.break { page-break-before: always; }
.hdr { margin-bottom: 3mm; line-height: 1.35; }
.wilaya { font-weight: 700; }
h1 { margin: 2mm 0 1mm; font-size: 15pt; text-align: center; }
.sub { text-align: center; margin-bottom: 3mm; font-size: 10pt; }
.meta {
  display: flex; flex-wrap: wrap; gap: 2mm 8mm;
  border: 1px solid #333; padding: 2mm 3mm; margin-bottom: 4mm; font-size: 10pt;
}
.meta .lab { color: #444; margin-inline-end: 2mm; }
.bud { font-family: "Courier New", monospace; margin-inline-start: 2mm; }
.amounts { border: 1px solid #333; padding: 3mm 4mm; }
.amounts .row {
  display: flex; justify-content: space-between; gap: 8mm;
  padding: 1.5mm 0; border-bottom: 1px dotted #ccc;
}
.amounts .row.ifr { font-weight: 700; }
.amounts .row.tot { font-weight: 700; font-size: 12pt; border-bottom: none; margin-top: 2mm; }
.foot { margin-top: 8mm; }
.foot .stamp { min-width: 45mm; min-height: 22mm; margin-inline-start: auto; }
${AMOUNT_WORDS_CSS}
</style>
</head>
<body>
${pages}
</body>
</html>`;
}
