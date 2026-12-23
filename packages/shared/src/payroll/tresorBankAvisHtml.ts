/**
 * HTML — bank إشعار بالتحويل, A4 landscape. One avis per worker, three per
 * sheet (190mm printable height), dashed cut lines between them.
 */
import type { TresorBankAvisDocument } from './tresorBankAvis';
import { tresorBankAvisLabels } from './tresorBankAvis';
import type { DocumentLocale } from './decompteHtml';
import { AMOUNT_WORDS_CSS, amountWordsLineHtml } from './amountWordsLine';
import { pageGeometryCss } from '../print/pageGeometry';
import { buildTresorFormHeaderHtml, TRESOR_FORM_HEADER_CSS } from './tresorFormHeaderHtml';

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

function avisHtml(doc: TresorBankAvisDocument, locale: DocumentLocale): string {
  const fr = locale === 'fr';
  const L = tresorBankAvisLabels(locale);
  const bank = (fr ? doc.bankLabel_fr : doc.bankLabel_ar).trim();
  const rawMode = fr ? doc.paymentMode_fr : doc.paymentMode_ar;
  const mode = bank && !rawMode.includes(bank) ? `${rawMode} - ${bank}` : rawMode;
  const subProgram = fr ? doc.subProgram_fr : doc.subProgram_ar;
  const reference = fr ? doc.reference_fr : doc.reference_ar;
  const words = fr ? doc.amountInWords_fr : doc.amountInWords_ar;

  const header = buildTresorFormHeaderHtml({
    title: L.title,
    titleSub: L.titleSub,
    republic: fr ? doc.org.republic_fr : doc.org.republic_ar,
    org: doc.org,
    locale,
    year: doc.year,
    month: doc.month,
    printDate: doc.printDate,
    ordonnateurCode: doc.ordonnateurCode,
    employeesLabel: fr ? doc.employeesLabel_fr : doc.employeesLabel_ar,
    subject: fr ? doc.subject_fr : doc.subject_ar,
    paymentMode: mode,
    paymentCount: '1',
    bankLabel: bank,
    pack: doc.pack,
    headerMode: 'compact',
  });

  return `${header}
  <table class="body">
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
        <td class="name">${esc(doc.beneficiary)}</td>
        <td class="acc">${esc(doc.account)}</td>
        <td class="sub">${esc(subProgram)}</td>
        <td class="num">${esc(fmtDa(doc.amount))}</td>
        <td></td>
        <td class="ref">${esc(reference)}</td>
      </tr>
    </tbody>
  </table>
  <footer class="foot">
    ${amountWordsLineHtml(L.amountWordsPrefix, words, fr ? 'fr' : 'ar', esc)}
  </footer>`;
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
.page { direction: rtl; }
.lang-fr .page { direction: ltr; }
.page.break { page-break-after: always; break-after: page; }
@media screen { .page { width: 277mm; min-width: 277mm; } }
${TRESOR_FORM_HEADER_CSS}
/* Three slots per sheet: 3 x 63mm = 189mm printable height. Dashed line under each slot but the last. */
.slip {
  height: 63mm;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  padding-top: 1.5mm;
  border-bottom: 1px dashed #888;
}
.slip.last { border-bottom: 0; }
.slip .hdr-compact .hdr-text { margin-bottom: 0.6mm; line-height: 1.08; }
.slip .hdr-compact .hdr-text .republic { font-size: 9pt; }
.slip .hdr-compact .hdr-text .republic-fr { font-size: 7pt; }
.slip .hdr-compact .hdr-text .t1 { font-size: calc(9.5pt + 2px); margin-top: 0; }
.slip .hdr-compact .hdr-text .t2 { font-size: calc(6.8pt + 4px); margin-top: 0; }
.slip .hdr-compact .hdr-row { align-items: flex-start; margin-bottom: 1.5mm; gap: 4mm; }
.slip .hdr-compact .meta-kv {
  display: block;
  flex: 1 1 auto;
  min-width: 0;
  font-size: 7.6pt;
  line-height: 1.18;
}
.slip .hdr-compact .meta-kv .kv { margin: 0; white-space: nowrap; }
.slip .hdr-compact table.mid2,
.slip .hdr-compact table.lolf3 { font-size: 7.2pt; flex: 0 0 auto; }
.slip .hdr-compact table.mid2 { width: 68mm; }
.slip .hdr-compact table.lolf3 { width: 92mm; }
.slip .hdr-compact table.mid2 td,
.slip .hdr-compact table.lolf3 th,
.slip .hdr-compact table.lolf3 td { padding: 0.35mm 1.2mm; line-height: 1.12; }
table.body {
  width: 100%;
  border-collapse: collapse;
  font-size: 9.5pt;
}
table.body th,
table.body td {
  border: 1px solid #000;
  padding: 1.6mm 1.5mm;
  vertical-align: middle;
}
table.body th {
  font-weight: 700;
  text-align: center;
  font-size: 8.5pt;
  padding: 1.2mm 1.5mm;
}
td.name {
  text-align: right;
  font-size: 10.5pt;
  font-weight: 700;
}
.lang-fr td.name { text-align: left; }
td.acc {
  font-family: Consolas, monospace;
  font-size: 10pt;
  font-weight: 700;
  text-align: center;
  white-space: nowrap;
  width: 1%;
}
td.sub, td.ref { text-align: center; }
td.num {
  text-align: center;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  font-size: 10.5pt;
  font-weight: 700;
}
.foot { margin-top: 2.5mm; font-weight: 700; font-size: 9.5pt; }
${AMOUNT_WORDS_CSS}
/* Arabic amount in words: -4px vs the shared +4px (back to the line size). */
.slip .words[dir="rtl"] > * { font-size: 1em; }
`;

export function buildTresorBankAvisHtml(
  docs: TresorBankAvisDocument[],
  locale: DocumentLocale = 'ar',
): string {
  if (docs.length === 0) return '';
  const sheets: string[] = [];
  for (let i = 0; i < docs.length; i += 3) {
    const slots = [0, 1, 2].map((k) => {
      const doc = docs[i + k];
      const cls = k === 2 ? 'slip last' : 'slip';
      return `<div class="${cls}">${doc ? avisHtml(doc, locale) : ''}</div>`;
    });
    sheets.push(slots.join('\n  '));
  }
  const pages = sheets
    .map(
      (body, i) =>
        `<section class="page${i < sheets.length - 1 ? ' break' : ''}">\n  ${body}\n</section>`,
    )
    .join('\n');
  const langClass = locale === 'fr' ? 'lang-fr' : '';
  return `<!DOCTYPE html>
<html lang="${locale}" dir="${locale === 'fr' ? 'ltr' : 'rtl'}">
<head>
<meta charset="utf-8"/>
<title>${locale === 'fr' ? 'Avis de virement — banques' : 'إشعار بالتحويل — البنوك'}</title>
<style>${CSS}</style>
</head>
<body class="${langClass}">
${pages}
</body>
</html>`;
}
