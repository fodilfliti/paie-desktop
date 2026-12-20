/**
 * HTML for settlement Décomptes list (Etat NV) — A4 landscape.
 */
import type { SettlementListDocument } from './settlementList';
import { settlementListLabels } from './settlementList';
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
  doc: SettlementListDocument,
  locale: DocumentLocale,
  pageBreak: boolean,
): string {
  const fr = locale === 'fr';
  const L = settlementListLabels(locale);
  const republic = fr ? doc.org.republic_fr : doc.org.republic_ar;
  const ministry = fr ? doc.org.ministry_fr : doc.org.ministry_ar;
  const office = fr ? doc.org.office_fr : doc.org.office_ar;
  const place = fr ? doc.org.place_fr : doc.org.place_ar;
  const employees = fr ? doc.employeesLabel_fr : doc.employeesLabel_ar;
  const mode = fr ? doc.paymentMode_fr : doc.paymentMode_ar;
  const words = fr ? doc.amountInWords_fr : doc.amountInWords_ar;
  const period = `${locale === 'fr' ? payrollMonthNameFr(doc.month) : payrollMonthNameAr(doc.month)} ${doc.year}`;

  const rows = doc.rows
    .map(
      (r) => `<tr>
      <td class="n">${r.lineNo}</td>
      <td class="mat">${esc(r.matricule)}</td>
      <td class="name">${esc(r.fullName)}</td>
      <td class="acc">${esc(r.account)}</td>
      <td class="num">${esc(fmtDa(r.base))}</td>
      <td class="num">${esc(fmtDa(r.montant))}</td>
      <td class="num">${esc(fmtDa(r.irg))}</td>
      <td class="num">${esc(fmtDa(r.ss))}</td>
      <td class="num">${esc(fmtDa(r.ifr))}</td>
      <td class="num strong">${esc(fmtDa(r.net))}</td>
    </tr>`,
    )
    .join('\n');

  const t = doc.totals;
  return `<section class="page${pageBreak ? ' break' : ''}">
  <header class="hdr">
    <div class="left">
      <div class="rep">${esc(republic)}</div>
      <div>${esc(ministry)}</div>
      <div>${esc(office)}</div>
    </div>
    <div class="mid">
      <h1>${esc(L.title)}</h1>
      <div class="sub">${esc(L.subtitle)}</div>
    </div>
    <div class="right">
      <div class="wilaya">${esc(place)}</div>
      <div>${esc(doc.printDate)}</div>
    </div>
  </header>

  <div class="meta">
    <div><span class="lab">${esc(L.period)}</span> <strong>${esc(period)}</strong></div>
    <div><strong>${esc(employees)}</strong></div>
    <div><strong>${esc(mode)}</strong></div>
    <div><strong>${esc(doc.ordonnateurCode)}</strong></div>
    <div>${doc.headcount}</div>
  </div>

  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>${esc(L.matricule)}</th>
        <th>${esc(L.name)}</th>
        <th>${esc(L.account)}</th>
        <th>${esc(L.base)}</th>
        <th>${esc(L.montant)}</th>
        <th>${esc(L.irg)}</th>
        <th>${esc(L.ss)}</th>
        <th>${esc(L.ifr)}</th>
        <th>${esc(L.net)}</th>
      </tr>
    </thead>
    <tbody>
      ${rows}
    </tbody>
    <tfoot>
      <tr>
        <td colspan="4" class="tot-lab">${esc(L.total)}</td>
        <td class="num">${esc(fmtDa(t.base))}</td>
        <td class="num">${esc(fmtDa(t.montant))}</td>
        <td class="num">${esc(fmtDa(t.irg))}</td>
        <td class="num">${esc(fmtDa(t.ss))}</td>
        <td class="num">${esc(fmtDa(t.ifr))}</td>
        <td class="num strong">${esc(fmtDa(t.net))}</td>
      </tr>
    </tfoot>
  </table>

  ${amountWordsLineHtml(
    locale === 'fr' ? 'Le montant net est arrêté à' : ': يحدد المبلغ الصافي ب',
    words,
    fr ? 'fr' : 'ar',
    esc,
  )}
</section>`;
}

export function buildSettlementListHtml(
  docs: SettlementListDocument | SettlementListDocument[],
  locale: DocumentLocale = 'ar',
): string {
  const list = Array.isArray(docs) ? docs : [docs];
  const dir = locale === 'ar' ? 'rtl' : 'ltr';
  const pages = list.map((d, i) => docPageHtml(d, locale, i > 0)).join('\n');

  return `<!DOCTYPE html>
<html lang="${locale}" dir="${dir}">
<head>
<meta charset="utf-8"/>
<title>${locale === 'fr' ? 'Liste des décomptes' : 'قائمة التسوية'}</title>
<style>
${pageGeometryCss('a4-landscape')}
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: "Times New Roman", "Noto Naskh Arabic", serif;
  font-size: 10pt;
  color: #111;
}
.page { padding: 2mm 3mm; }
.page.break { page-break-before: always; }
.hdr {
  display: grid;
  grid-template-columns: 1fr 1.4fr 1fr;
  gap: 4mm;
  align-items: start;
  margin-bottom: 3mm;
}
.hdr .mid { text-align: center; }
.hdr .rep { font-size: calc(10pt + 4px); font-weight: 700; }
.hdr h1 {
  margin: 0;
  font-size: 16pt;
  font-weight: 700;
  letter-spacing: 0.02em;
}
.hdr .sub { font-size: 10pt; margin-top: 1mm; }
.hdr .right { text-align: end; }
.wilaya { font-weight: 700; }
.meta {
  display: flex;
  flex-wrap: wrap;
  gap: 3mm 8mm;
  margin-bottom: 3mm;
  font-size: 10pt;
  border: 1px solid #222;
  padding: 2mm 3mm;
}
.meta .lab { color: #444; margin-inline-end: 2mm; }
table {
  width: 100%;
  border-collapse: collapse;
  font-size: 9pt;
}
th, td {
  border: 1px solid #333;
  padding: 1.2mm 1.5mm;
  vertical-align: middle;
}
th {
  background: #f0f0f0;
  font-weight: 700;
  white-space: nowrap;
}
td.n, td.mat, td.acc, td.num { font-family: "Courier New", monospace; }
td.n { text-align: center; width: 8mm; }
td.mat { white-space: nowrap; }
td.acc { font-size: 9.5pt; font-weight: 600; }
td.num { text-align: center; font-variant-numeric: tabular-nums; white-space: nowrap; font-size: 10pt; font-weight: 600; }
td.strong, .num.strong { font-weight: 700; }
td.name { max-width: 45mm; font-size: 10pt; font-weight: 600; }
tfoot td { font-weight: 700; background: #f7f7f7; }
.tot-lab { text-align: end; }
${AMOUNT_WORDS_CSS}
</style>
</head>
<body>
${pages}
</body>
</html>`;
}
