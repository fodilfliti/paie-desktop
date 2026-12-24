/**
 * R4 HTML — بيان بالتحويل, A4 portrait, R1-style header, 4 columns, 20 rows/page.
 */
import type { TresorAvisDocument } from './tresorAvisVirement';
import { tresorAvisLabels } from './tresorAvisVirement';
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

function docPageHtml(
  doc: TresorAvisDocument,
  locale: DocumentLocale,
  pageBreak: boolean,
): string {
  const fr = locale === 'fr';
  const L = tresorAvisLabels(locale);
  const republic = fr ? doc.org.republic_fr : doc.org.republic_ar;
  const employees = fr ? doc.employeesLabel_fr : doc.employeesLabel_ar;
  const rawMode = fr ? doc.paymentMode_fr : doc.paymentMode_ar;
  const subject = fr ? doc.subject_fr : doc.subject_ar;
  const bank = (fr ? doc.bankLabel_fr : doc.bankLabel_ar)?.trim() || '';
  const mode = bank && !rawMode.includes(bank) ? `${rawMode} - ${bank}` : rawMode;
  const words = fr ? doc.amountInWords_fr : doc.amountInWords_ar;
  const subProgram = fr ? doc.subProgram_fr : doc.subProgram_ar;

  const rows = doc.rows
    .map(
      (r) => `<tr>
      <td class="name">${esc(r.beneficiary)}</td>
      <td class="sub">${esc(subProgram)}</td>
      <td class="acc">${esc(r.account)}</td>
      <td class="num">${esc(fmtDa(r.amount))}</td>
    </tr>`,
    )
    .join('\n');
  const sparse = doc.rows.length <= 1;

  const header = buildTresorFormHeaderHtml({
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
    paymentCount: String(doc.groupPageCount ?? doc.pageCount),
    showPaymentCount: true,
    bankLabel: bank,
    pack: doc.pack,
    pageNo: doc.pageNo,
    headerMode: 'compact',
  });

  // Global total (last page of a multi-page slice): Arabic only, in both locales.
  const AR = tresorAvisLabels('ar');
  const grandLabel = AR.grandTotal;
  const grandWords =
    doc.grandTotal !== undefined
      ? amountWordsLineHtml(`${AR.grandTotal} :`, doc.grandTotalWords_ar ?? '', 'ar', esc)
      : '';

  const foot = `<footer class="foot">
    ${amountWordsLineHtml(L.amountWordsPrefix, words, fr ? 'fr' : 'ar', esc)}
    ${grandWords}
  </footer>`;

  return `<section class="page${sparse ? ' fill' : ''}${pageBreak ? ' break' : ''}">
  ${header}
  <div class="body-grow">
    <table class="body${sparse ? ' single-row' : ''}">
      <thead>
        <tr>
          <th>${esc(L.beneficiary)}</th>
          <th>${esc(L.subProgram)}</th>
          <th>${esc(L.account)}</th>
          <th>${esc(L.amount)}</th>
        </tr>
      </thead>
      <tbody>
        ${rows || `<tr><td colspan="4" class="empty">—</td></tr>`}
        <tr class="tot">
          <td colspan="3">${esc(L.total)}</td>
          <td class="num">${esc(fmtDa(doc.total))}</td>
        </tr>${
          doc.grandTotal !== undefined
            ? `
        <tr class="tot grand">
          <td colspan="3">${esc(grandLabel)}</td>
          <td class="num">${esc(fmtDa(doc.grandTotal))}</td>
        </tr>`
            : ''
        }
      </tbody>
    </table>
    ${foot}
  </div>
</section>`;
}

const CSS = `
${pageGeometryCss('a4-portrait')}
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: Arial, "Segoe UI", Tahoma, sans-serif;
  font-size: 9pt;
  color: #000;
  background: #fff;
}
.page { direction: rtl; }
.page.break { page-break-after: always; break-after: page; }
.lang-fr .page { direction: ltr; }
.page.fill {
  display: flex;
  flex-direction: column;
  min-height: 277mm;
}
.page.fill .body-grow {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  justify-content: center;
  margin: 4mm 0;
}
${TRESOR_FORM_HEADER_CSS}
table.body {
  width: 100%;
  border-collapse: collapse;
  font-size: 9.5pt;
  margin-top: 3mm;
}
table.body th,
table.body td {
  border: 1px solid #000;
  padding: 2.2mm 1.5mm;
  vertical-align: middle;
}
table.body th {
  font-weight: 700;
  text-align: center;
  padding: 2.5mm 1.5mm;
}
table.body.single-row th { padding: 3mm 2mm; }
table.body.single-row tbody tr:not(.tot) td {
  padding: 12mm 3mm;
  min-height: 18mm;
  font-size: 12pt;
  font-weight: 600;
}
table.body.single-row tbody tr.tot td { padding: 5mm 2.5mm; }
td.num {
  text-align: center;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  font-size: 10.5pt;
  font-weight: 600;
}
td.name {
  text-align: right;
  font-size: 10.5pt;
  font-weight: 600;
}
.lang-fr td.name { text-align: left; }
td.sub { text-align: center; }
td.acc {
  font-family: Consolas, monospace;
  font-size: 9.5pt;
  font-weight: 600;
  text-align: center;
  white-space: nowrap;
}
td.empty { text-align: center; }
tr.tot td { font-weight: 700; }
tr.tot.grand td { border-top: 2px solid #000; }
.foot { margin-top: 5mm; font-weight: 700; font-size: 10pt; }
.foot .words + .words { margin-top: 5mm; }
${AMOUNT_WORDS_CSS}
`;

export function buildTresorAvisHtml(
  docs: TresorAvisDocument[],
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
<title>${locale === 'fr' ? 'Avis de virement' : 'بيان بالتحويل'}</title>
<style>${CSS}</style>
</head>
<body class="${langClass.trim()}">
${pages}
</body>
</html>`;
}
