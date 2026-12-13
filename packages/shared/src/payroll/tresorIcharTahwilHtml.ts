/**
 * R5 HTML — إشعار بالتحويل (COS), A4 landscape.
 */
import type { TresorIcharDocument } from './tresorIcharTahwil';
import { tresorIcharLabels } from './tresorIcharTahwil';
import type { DocumentLocale } from './decompteHtml';
import { AMOUNT_WORDS_CSS, amountWordsLineHtml } from './amountWordsLine';
import { pageGeometryCss } from '../print/pageGeometry';
import {
  buildTresorFormHeaderHtml,
  TRESOR_FORM_HEADER_CSS,
} from './tresorFormHeaderHtml';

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

function headerHtml(
  doc: TresorIcharDocument,
  locale: DocumentLocale,
  pageNo: number,
): string {
  const fr = locale === 'fr';
  const L = tresorIcharLabels(locale);
  const republic = fr ? doc.org.republic_fr : doc.org.republic_ar;
  const employees = fr ? doc.employeesLabel_fr : doc.employeesLabel_ar;
  const mode = fr ? doc.paymentMode_fr : doc.paymentMode_ar;
  const subject = fr ? doc.subject_fr : doc.subject_ar;
  const bank = fr ? doc.bankLabel_fr : doc.bankLabel_ar;
  return buildTresorFormHeaderHtml({
    title: L.title,
    titleSub: L.titleSub,
    republic,
    org: doc.org,
    locale,
    year: doc.year,
    month: doc.month,
    printDate: doc.printDate,
    ordonnateurCode: doc.ordonnateurCode,
    employeesLabel: employees,
    subject,
    paymentMode: mode,
    paymentCount: '1',
    bankLabel: bank,
    pack: doc.pack,
    pageNo,
    // One COS line + short LOLF: keep mid/lolf tables compact.
    headerMode: 'compact',
  });
}

/** Page 1 — full إشعار (header + table + amount words), unchanged. */
function docPageHtml(doc: TresorIcharDocument, locale: DocumentLocale): string {
  const fr = locale === 'fr';
  const L = tresorIcharLabels(locale);
  const words = fr ? doc.amountInWords_fr : doc.amountInWords_ar;
  const beneficiary = fr ? doc.beneficiary_fr : doc.beneficiary_ar;
  const subProgram = fr ? doc.subProgram_fr : doc.subProgram_ar;
  const reference = fr ? doc.reference_fr : doc.reference_ar;

  return `<section class="page">
  ${headerHtml(doc, locale, 1)}
  <table class="body single-row">
    <thead>
      <tr>
        <th>${esc(L.beneficiary)}</th>
        <th>${esc(L.creditorAccount)}</th>
        <th>${esc(L.subProgram)}</th>
        <th>${esc(L.netAmount)}</th>
        <th>${esc(L.accountantDed)}</th>
        <th>${esc(L.reference)}</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td class="name">${esc(beneficiary)}</td>
        <td class="acc">${esc(doc.creditorAccount)}</td>
        <td class="sub">${esc(subProgram)}</td>
        <td class="num num-imp">${esc(fmtDa(doc.netAmount))}</td>
        <td class="empty"></td>
        <td class="ref">${esc(reference)}</td>
      </tr>
    </tbody>
  </table>
  <footer class="foot">
    ${amountWordsLineHtml(L.amountWordsPrefix, words, fr ? 'fr' : 'ar', esc)}
  </footer>
</section>`;
}

/**
 * Page 2 — same header top (no body table), then المجموع + amount in words.
 * Matches the companion treasury paper printed with R5.
 */
function companionPageHtml(doc: TresorIcharDocument, locale: DocumentLocale): string {
  const fr = locale === 'fr';
  const L = tresorIcharLabels(locale);
  const words = fr ? doc.amountInWords_fr : doc.amountInWords_ar;
  const beneficiary = fr ? doc.beneficiary_fr : doc.beneficiary_ar;
  const reference = fr ? doc.reference_fr : doc.reference_ar;

  return `<section class="page companion-page break">
  ${headerHtml(doc, locale, 2)}
  <div class="companion-body" dir="${fr ? 'ltr' : 'rtl'}">
    <div class="companion-period">${esc(reference)}</div>
    <div class="companion-acc">${esc(doc.creditorAccount)}</div>
    <div class="companion-line">
      <span class="companion-name">${esc(beneficiary)}</span>
      <span class="companion-ref">${esc(reference)}</span>
      <span class="companion-n">1</span>
    </div>
  </div>
  <div class="total-block" dir="${fr ? 'ltr' : 'rtl'}">
    <div class="total-row">
      <div class="total-lab">${esc(L.total)}</div>
      <div class="total-amt">${esc(fmtDa(doc.netAmount))}</div>
    </div>
    ${amountWordsLineHtml(L.amountWordsPrefix, words, fr ? 'fr' : 'ar', esc)}
  </div>
</section>`;
}

const CSS = `
${pageGeometryCss('a4-landscape')}
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: Arial, "Segoe UI", Tahoma, sans-serif;
  font-size: 9pt;
  color: #000;
  background: #fff;
}
.page { direction: rtl; padding: 3mm 4mm; }
.lang-fr .page { direction: ltr; }
${TRESOR_FORM_HEADER_CSS}
/* R5: denser mid + LOLF — only a few header cells, must not dominate landscape. */
.hdr-compact table.mid2,
.hdr-compact table.lolf3 {
  width: 58mm;
  font-size: 7pt;
}
.hdr-compact table.lolf3 { width: 72mm; }
.hdr-compact table.mid2 td,
.hdr-compact table.lolf3 th,
.hdr-compact table.lolf3 td {
  padding: 0.6mm 1mm;
  line-height: 1.2;
}
table.body {
  width: 100%;
  border-collapse: collapse;
  font-size: 8.5pt;
  margin-top: 2.5mm;
}
table.body th,
table.body td {
  border: 1px solid #000;
  padding: 1.2mm 1.5mm;
  vertical-align: middle;
}
table.body th {
  font-weight: 700;
  text-align: center;
  padding: 1mm 1.5mm;
}
/* Single beneficiary row — more vertical space (one-line reports). */
table.body.single-row th {
  padding: 2mm 2mm;
}
table.body.single-row tbody td {
  padding: 7mm 3mm;
  min-height: 14mm;
}
td.num {
  text-align: center;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
td.num-imp { font-weight: 700; }
td.name { text-align: right; }
.lang-fr td.name { text-align: left; }
td.sub, td.ref { text-align: center; }
td.acc {
  font-family: Consolas, monospace;
  font-size: 7.5pt;
  text-align: center;
  word-break: break-all;
}
td.empty { text-align: center; }
.foot { margin-top: 4mm; font-weight: 700; font-size: 10pt; }
.page.break {
  page-break-before: always;
  break-before: page;
}
.companion-body {
  margin-top: 6mm;
  text-align: center;
  font-size: 11pt;
  font-weight: 700;
  line-height: 1.7;
}
.companion-period { margin-bottom: 3mm; }
.companion-acc {
  font-family: Consolas, "Courier New", monospace;
  font-size: 12pt;
  letter-spacing: 0.04em;
  margin-bottom: 4mm;
}
.companion-line {
  display: flex;
  flex-direction: row;
  justify-content: center;
  align-items: baseline;
  gap: 10mm;
  flex-wrap: wrap;
}
.companion-name { max-width: 140mm; }
.companion-ref, .companion-n { white-space: nowrap; }
.total-block {
  width: 100%;
  max-width: 240mm;
  margin: 16mm auto 0;
  text-align: center;
}
.total-row {
  display: flex;
  flex-direction: row;
  justify-content: center;
  align-items: baseline;
  gap: 18mm;
  margin-bottom: 8mm;
  font-size: 16pt;
  font-weight: 700;
}
.total-lab { min-width: 28mm; }
.total-amt {
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.02em;
  min-width: 40mm;
  text-align: center;
}
.companion-page .words {
  justify-content: center;
  font-size: 12pt;
  margin-top: 2mm;
}
${AMOUNT_WORDS_CSS}
`;

export function buildTresorIcharHtml(
  doc: TresorIcharDocument,
  locale: DocumentLocale = 'ar',
): string {
  const pages = `${docPageHtml(doc, locale)}\n${companionPageHtml(doc, locale)}`;
  const langClass = locale === 'fr' ? ' lang-fr' : '';
  return `<!DOCTYPE html>
<html lang="${locale}" dir="${locale === 'fr' ? 'ltr' : 'rtl'}">
<head>
<meta charset="utf-8"/>
<title>${locale === 'fr' ? 'Avis de virement COS' : 'إشعار بالتحويل'}</title>
<style>${CSS}</style>
</head>
<body class="${langClass.trim()}">
${pages}
</body>
</html>`;
}
