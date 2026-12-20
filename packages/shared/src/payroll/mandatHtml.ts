/**
 * HTML for حوالة التسديد — landscape form from mandat_paie.fr3 (320×320, margins 25/25/10/10).
 */
import type { MandatDocument } from './mandat';
import { MANDAT_AR, mandatLabels } from './mandatFr3';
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

function cell(v: string): string {
  return `<td>${esc(v)}</td>`;
}

function docPageHtml(doc: MandatDocument, locale: DocumentLocale, pageBreak: boolean): string {
  const fr = locale === 'fr';
  const L = mandatLabels(locale);
  const ministry = fr ? doc.org.ministry_fr : doc.org.ministry_ar;
  const office = fr ? doc.org.office_fr : doc.org.office_ar;
  const republic = fr ? doc.org.republic_fr : doc.org.republic_ar;
  const place = fr ? doc.org.place_fr : doc.org.place_ar;
  const employees = fr ? doc.employeesLabel_fr : doc.employeesLabel_ar;
  const mode = fr ? doc.paymentMode_fr : doc.paymentMode_ar;
  const words = fr ? doc.amountInWords_fr : doc.amountInWords_ar;
  const isPri = doc.variant === 'pri';
  const isDec = doc.variant === 'dec';
  const q = doc.quarter ?? doc.month;
  const mName = fr ? payrollMonthNameFr(doc.month) : payrollMonthNameAr(doc.month);
  const refsLabel = isPri
    ? `${L.salaryQuarter} ${q}/${doc.year}`
    : isDec
      ? `${L.salaryDec} ${mName} ${doc.year}`
      : `${L.salaryMonth} ${mName} ${doc.year}`;
  const chapterValue =
    isPri || doc.channel === 'BANKS' ? L.chapitreMultiple : '';

  const rows = doc.rows
    .map((r) => {
      const bank = fr ? r.bankLabel_fr : r.bankLabel_ar;
      return `<tr>
        <td class="refs">${esc(refsLabel)}</td>
        <td></td>
        <td></td>
        <td class="num">${esc(fmtDa(r.net))}</td>
        <td></td>
        <td class="num">${esc(fmtDa(r.net))}</td>
        <td class="bank">${esc(bank)}</td>
      </tr>`;
    })
    .join('\n');

  const chapterRows = MANDAT_AR.chapterCodes
    .map((code, i) => {
      const amt = i === 0 ? fmtDa(doc.totalNet) : '';
      return `<tr><td class="num">${esc(amt)}</td><td class="code">${esc(code)}</td><td>${esc(L.chapter)}</td></tr>`;
    })
    .join('\n');

  const quarterMeta = isPri
    ? `<div class="box">${q}/${doc.year}<br/><span class="lab">${esc(L.quarter)}</span></div>`
    : '';

  const treasurer = isPri
    ? `<aside class="treasurer">
  <div class="sec-title">${esc(L.treasurerTitle)}</div>
  <div>${esc(L.treasurerName)}</div>
  <div class="ccp">${esc(L.treasurerCcp)}</div>
</aside>`
    : '';

  return `<section class="page${pageBreak ? ' break' : ''}">
  <header class="hdr">
    <div class="hdr-left">
      <div class="title">${esc(L.title)}</div>
      <div class="budget">${esc(L.budget)}</div>
    </div>
    <div class="hdr-mid">
      <div class="box">${esc(L.chapter)} <strong>${esc(chapterValue)}</strong></div>
      <div class="box">${esc(L.branch)}</div>
      <div class="box">${esc(L.ordonnateur)} <strong>${esc(doc.ordonnateurCode)}</strong></div>
      <div class="box">${esc(L.year)} <strong>${doc.year}</strong></div>
    </div>
    <div class="hdr-right">
      <div>${esc(republic)}</div>
      <div>${esc(ministry)}</div>
      <div>${esc(office)}</div>
      <div class="wilaya">${esc(place)}</div>
    </div>
  </header>

  <div class="meta">
    <div class="box">${esc(employees)}<br/><span class="lab">${esc(L.employeesSection)}</span></div>
    <div class="box">${esc(mode)}<br/><span class="lab">${esc(L.paymentMode)}</span></div>
    ${quarterMeta}
    <div class="box">${esc(doc.printDate)}<br/><span class="lab">${esc(L.date)}</span></div>
    <div class="box">1<br/><span class="lab">${esc(L.page)}</span></div>
    <div class="box"><br/><span class="lab">${esc(L.num)}</span></div>
  </div>

  <table class="body">
    <thead>
      <tr>
        <th>${esc(L.refs)}</th>
        <th>${esc(L.paymentList)}</th>
        <th>${esc(L.lineNo)}</th>
        <th>${esc(L.netAmount)}</th>
        <th>${esc(L.accountantDed)}</th>
        <th>${esc(L.amount)}</th>
        <th>${esc(L.beneficiaries).replace(/\n/g, '<br/>')}</th>
      </tr>
    </thead>
    <tbody>
      ${rows || `<tr><td colspan="7" class="empty">—</td></tr>`}
    </tbody>
  </table>

  <footer class="foot">
    <div class="foot-left">
      <div class="sec-title">${esc(L.insertion)}</div>
      <table class="chap">${chapterRows}
        <tr class="tot"><td class="num">${esc(fmtDa(doc.mandatTotal))}</td><td colspan="2">${esc(L.total)}</td></tr>
      </table>
      <div class="stamp" aria-hidden="true"></div>
    </div>
    <div class="foot-mid">
      <div class="sec-title">${esc(L.accountantBox)}</div>
      <div class="line">${esc(L.grossTotal)} : …………</div>
      <div class="line">${esc(L.acceptedExpenses)} : …………</div>
      <div class="line">${esc(L.accountantRetentions)} : …………</div>
      <div class="line">${esc(L.netLabel)} : …………</div>
    </div>
    <div class="foot-right">
      <div class="sec-title">${esc(L.netLabel)} <strong>${esc(fmtDa(doc.totalNet))}</strong></div>
      <div class="sec-title">${esc(L.deductionsDetail)}</div>
      <table class="ded">
        <tr><td>${esc(L.ssEmployee)}</td><td class="code">${esc(L.ssEmployeeCode)}</td><td class="num">${esc(fmtDa(doc.totalSs))}</td></tr>
        <tr><td></td><td class="code">${esc(L.ssEmployerCode)}</td><td class="num">${esc(fmtDa(doc.totalSsEmployer))}</td></tr>
        <tr><td>${esc(L.irg)}</td><td class="code">${esc(L.irgCode)}</td><td class="num">${esc(fmtDa(doc.totalIrg))}</td></tr>
        <tr><td>${esc(L.pension)}</td><td class="code"></td><td class="num">0,00</td></tr>
        <tr><td>${esc(L.serviceIndemnity)}</td><td class="code"></td><td class="num"></td></tr>
        <tr><td>${esc(L.mutuelle)}</td><td class="code">${esc(L.mutuelleCode)}</td><td class="num">${esc(fmtDa(doc.totalMutuelle))}</td></tr>
        <tr><td>${esc(L.otherDed)}</td><td class="code">${esc(L.otherCode)}</td><td class="num">${esc(fmtDa(doc.totalAutres + doc.totalOeuvreSocial))}</td></tr>
        <tr><td></td><td class="code">${esc(L.cosCode)}</td><td class="num">${esc(fmtDa(doc.totalOeuvreSocial))}</td></tr>
        <tr class="tot"><td colspan="2">${esc(L.totalDeductions)}</td><td class="num">${esc(fmtDa(doc.totalDeductions))}</td></tr>
        <tr class="tot"><td colspan="2">${esc(L.mandatGross)}</td><td class="num">${esc(fmtDa(doc.mandatTotal))}</td></tr>
      </table>
    </div>
  </footer>
  ${amountWordsLineHtml(L.amountInWordsPrefix, words, fr ? 'fr' : 'ar', esc)}
  ${treasurer}
</section>`;
}

const CSS = `
${pageGeometryCss('mandat-320')}
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: Arial, "Segoe UI", Tahoma, sans-serif;
  font-size: 10pt;
  color: #000;
  background: #fff;
}
.page {
  direction: rtl;
}
.page.break { page-break-after: always; }
.lang-fr .page { direction: ltr; }
.hdr {
  display: grid;
  grid-template-columns: 1.1fr 1fr 1.3fr;
  gap: 6px;
  margin-bottom: 6px;
  align-items: start;
}
.hdr-left .title {
  font-size: 18pt;
  font-weight: 700;
  text-decoration: underline;
  text-align: center;
}
.hdr-left .budget {
  font-size: 16pt;
  font-weight: 700;
  text-align: center;
  margin-top: 8px;
}
.hdr-right {
  text-align: right;
  font-weight: 700;
  font-size: 11pt;
  line-height: 1.35;
}
.lang-fr .hdr-right { text-align: left; }
.wilaya { text-align: center; margin-top: 4px; }
.hdr-mid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 3px;
}
.box {
  border: 1px solid #000;
  padding: 3px 5px;
  text-align: center;
  min-height: 28px;
}
.box .lab { font-size: 8pt; font-weight: 700; }
.meta {
  display: grid;
  grid-template-columns: 1.4fr 1.2fr 1fr 0.7fr 0.6fr;
  gap: 0;
  margin: 6px 0;
}
.meta .box { border-left: none; }
.meta .box:first-child { border-left: 1px solid #000; }
.lang-fr .meta .box { border-left: 1px solid #000; border-right: none; }
.lang-fr .meta .box:last-child { border-right: 1px solid #000; }
table.body {
  width: 100%;
  border-collapse: collapse;
  margin-bottom: 6px;
}
table.body th, table.body td {
  border: 1px solid #000;
  padding: 4px 5px;
  vertical-align: middle;
}
table.body th {
  font-size: 9pt;
  font-weight: 700;
  text-align: center;
}
table.body td.num { text-align: center; font-variant-numeric: tabular-nums; font-size: 10.5pt; font-weight: 600; }
table.body td.bank { text-align: center; font-weight: 700; }
table.body td.refs { text-align: center; font-size: 9pt; }
table.body td.empty { text-align: center; color: #666; }
.foot {
  display: grid;
  grid-template-columns: 1.1fr 1.2fr 1.5fr;
  gap: 6px;
  min-height: 55mm;
}
.foot > div { border: 1px solid #000; padding: 4px 6px; }
.sec-title {
  font-weight: 700;
  text-align: center;
  border-bottom: 1px solid #000;
  margin: -4px -6px 6px;
  padding: 3px;
  font-size: 9pt;
}
table.chap, table.ded {
  width: 100%;
  border-collapse: collapse;
  font-size: 8.5pt;
}
table.chap td, table.ded td {
  padding: 2px 3px;
  border-bottom: 1px dotted #999;
}
table.chap td.code, table.ded td.code {
  font-size: 7.5pt;
  white-space: nowrap;
}
td.num { text-align: center; font-variant-numeric: tabular-nums; }
tr.tot td { font-weight: 700; border-top: 1px solid #000; }
.foot-mid .line { margin: 6px 0; font-size: 9pt; font-weight: 700; text-align: right; }
.lang-fr .foot-mid .line { text-align: left; }
.stamp {
  margin-top: 12px;
  min-height: 22mm;
}
.sign {
  margin-top: 18px;
  text-align: center;
  font-weight: 700;
}
${AMOUNT_WORDS_CSS}
.words {
  margin-top: 8px;
  font-size: 10pt;
  border-top: 1px solid #000;
  padding-top: 6px;
}
.treasurer {
  margin-top: 10px;
  border: 1px solid #000;
  padding: 6px 8px;
  max-width: 90mm;
  font-size: 9pt;
  text-align: center;
}
.treasurer .sec-title {
  margin: -6px -8px 6px;
  border-bottom: 1px solid #000;
}
.treasurer .ccp { margin-top: 4px; font-size: 8pt; }
`;

export function buildMandatHtml(
  docs: MandatDocument | MandatDocument[],
  locale: DocumentLocale = 'ar',
): string {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return '';
  const pages = list
    .map((d, i) => docPageHtml(d, locale, i < list.length - 1))
    .join('\n');
  const title = locale === 'fr' ? 'Mandat de paiement' : 'حوالة التسديد';
  const dir = locale === 'fr' ? 'ltr' : 'rtl';
  const hint = printPaperHintHtml(locale, 'mandat-320');
  return `<!DOCTYPE html>
<html lang="${locale}" dir="${dir}">
<head>
<meta charset="utf-8"/>
<title>${esc(title)}</title>
<style>${CSS}</style>
</head>
<body class="lang-${locale}">
${hint}
${pages}
</body>
</html>`;
}
