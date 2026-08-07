/**
 * HTML for قائمة التسديد — r_paie_tresor / r_paie_global (A3 landscape).
 *
 * FR3: PaperWidth 420 × PaperHeight 297, margins 10mm → printable ~400×277mm.
 * Screen: fixed page box; print: @page A3 landscape + 10mm (WebView2 may still need manual A3).
 * TD R1: max 15 workers per printed page (CCP/banks/Trésor) with per-page totals.
 */
import type { PaieListDocument } from './paieList';
import { paieListLabels } from './paieListFr3';
import type { DocumentLocale } from './decompteHtml';
import { AMOUNT_WORDS_CSS, amountWordsLineHtml } from './amountWordsLine';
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
  return n.toLocaleString('fr-DZ', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function docPageHtml(
  doc: PaieListDocument,
  locale: DocumentLocale,
  pageBreak: boolean,
  pageNo: number,
): string {
  const fr = locale === 'fr';
  const L = paieListLabels(locale);
  const republic = fr ? doc.org.republic_fr : doc.org.republic_ar;
  const ministry = fr ? doc.org.ministry_fr : doc.org.ministry_ar;
  const office = fr ? doc.org.office_fr : doc.org.office_ar;
  const place = fr ? doc.org.place_fr : doc.org.place_ar;
  const employees = fr ? doc.employeesLabel_fr : doc.employeesLabel_ar;
  const bank = fr ? doc.bankLabel_fr : doc.bankLabel_ar;
  const paymentMode =
    (fr ? doc.pack?.paymentMode_fr : doc.pack?.paymentMode_ar)?.trim() || bank;
  const subject = fr ? doc.subject_fr : doc.subject_ar;
  const words = fr ? doc.amountInWords_fr : doc.amountInWords_ar;
  const title = L.title.replace(/\n/g, '<br/>');
  const T = doc.totals;
  const chap = (code: string) =>
    `${esc(L.chapter)}<br/><span class="chap-code">${esc(code)}</span>`;

  const rows = doc.rows
    .map(
      (r) => `<tr>
      <td class="n">${r.lineNo}</td>
      <td class="name">${esc(r.designation)}</td>
      <td class="st">${esc(r.statut)}</td>
      <td class="acc">${esc(r.account)}</td>
      <td class="num">${esc(fmtDa(r.net))}</td>
      <td class="idx">${esc(r.indexNo)}</td>
      <td class="num">${esc(fmtDa(r.ss))}</td>
      <td class="num">${esc(fmtDa(r.mutuelle))}</td>
      <td class="num">${esc(fmtDa(r.otherDed))}</td>
      <td class="num">${esc(fmtDa(r.irg))}</td>
      <td class="num">${esc(fmtDa(r.oeuvreSocial))}</td>
      <td class="num">${esc(fmtDa(r.gross))}</td>
      <td class="num">${esc(fmtDa(r.sp))}</td>
      <td class="num">${esc(fmtDa(r.totalPrime))}</td>
      <td class="num">${esc(fmtDa(r.af))}</td>
      <td class="num">${r.absenceDays ? esc(fmtDa(r.absenceDays)) : ''}</td>
    </tr>`,
    )
    .join('\n');

  return `<section class="page${pageBreak ? ' break' : ''}">
  <header class="hdr">
    <div class="hdr-title">${title}</div>
    <div class="hdr-org">
      <div>${esc(republic)}</div>
      <div>${esc(ministry)}</div>
      <div class="wilaya">${esc(place)}</div>
      <div>${esc(office)}</div>
    </div>
  </header>

  <div class="meta">
    <div class="box"><span class="lab">${esc(L.preambuleNo)}</span><br/>${doc.pack?.programCodes ? `<strong>${esc(doc.pack.programCodes)}</strong>` : ''}</div>
    <div class="box"><span class="lab">${esc(L.mandatNo)}</span><br/>${doc.pack?.mandatNo ? `<strong>${esc(doc.pack.mandatNo)}</strong>` : ''}</div>
    <div class="box"><span class="lab">${esc(L.date)}</span><br/><strong>${esc(doc.pack?.mandatDate || doc.printDate)}</strong></div>
    <div class="box"><span class="lab">${esc(L.employeesSection)}</span><br/><strong>${esc(employees)}</strong></div>
    <div class="box"><span class="lab">${esc(L.paymentMode)}</span><br/><strong>${esc(paymentMode)}</strong></div>
    <div class="box"><span class="lab">${esc(L.matrix)}</span><br/><strong>${pageNo}</strong></div>
    <div class="box"><span class="lab">${esc(L.fiscalYear)}</span><br/><strong>${doc.year}</strong></div>
    <div class="box"><span class="lab">${esc(L.ordonnateur)}</span><br/><strong>${esc(doc.ordonnateurCode)}</strong></div>
    <div class="box"><span class="lab">${esc(fr ? 'Trésorier' : 'أمين الخزينة')}</span><br/>${
      (fr ? doc.pack?.treasurer_fr : doc.pack?.treasurer_ar)
        ? `<strong>${esc((fr ? doc.pack?.treasurer_fr : doc.pack?.treasurer_ar) ?? '')}</strong>`
        : ''
    }</div>
    <div class="box"><span class="lab">${esc(L.month)}</span><br/><strong>${doc.month}</strong></div>
    <div class="box"><span class="lab">${esc(L.bankInstitution)}</span><br/><strong>${esc(bank)}</strong></div>
    <div class="box wide"><span class="lab">${esc(L.subject)}</span><br/><strong>${esc(subject)}</strong></div>
  </div>

  <table class="body">
    <thead>
      <tr>
        <th rowspan="2">${esc(L.lineNo)}</th>
        <th rowspan="2">${esc(L.designation)}</th>
        <th rowspan="2">${esc(L.statut)}</th>
        <th rowspan="2">${esc(L.accountNo)}</th>
        <th rowspan="2">${esc(L.net)}</th>
        <th rowspan="2">${esc(L.indexNo)}</th>
        <th colspan="5">${esc(L.deductions)}</th>
        <th rowspan="2">${esc(L.gross)}</th>
        <th colspan="3">${esc(L.insertion)}</th>
        <th rowspan="2">${esc(L.absencePresence)}</th>
      </tr>
      <tr>
        <th>${esc(L.ss)}</th>
        <th>${esc(L.mutuelle)}</th>
        <th>${esc(L.otherDed)}</th>
        <th>${esc(L.irg)}</th>
        <th>${esc(L.oeuvreSocial)}</th>
        <th class="chap">${chap(L.chapter3111)}</th>
        <th class="chap">${chap(L.chapter3112)}</th>
        <th class="chap">${chap(L.chapter3111)}</th>
      </tr>
    </thead>
    <tbody>
      ${rows || `<tr><td colspan="16" class="empty">—</td></tr>`}
      <tr class="tot">
        <td colspan="4">${esc(L.total)}</td>
        <td class="num">${esc(fmtDa(T.net))}</td>
        <td></td>
        <td class="num">${esc(fmtDa(T.ss))}</td>
        <td class="num">${esc(fmtDa(T.mutuelle))}</td>
        <td class="num">${esc(fmtDa(T.otherDed))}</td>
        <td class="num">${esc(fmtDa(T.irg))}</td>
        <td class="num">${esc(fmtDa(T.oeuvreSocial))}</td>
        <td class="num">${esc(fmtDa(T.gross))}</td>
        <td class="num">${esc(fmtDa(T.sp))}</td>
        <td class="num">${esc(fmtDa(T.totalPrime))}</td>
        <td class="num">${esc(fmtDa(T.af))}</td>
        <td></td>
      </tr>
      <tr class="tot emp">
        <td colspan="11">${esc(L.employerShare)}</td>
        <td class="num">${esc(fmtDa(T.employerSs))}</td>
        <td colspan="4" class="num">${esc(fmtDa(T.grossWithEmployer))}</td>
      </tr>
    </tbody>
  </table>

  <footer class="foot">
    ${amountWordsLineHtml(L.amountInWordsPrefix, words, fr ? 'fr' : 'ar', esc)}
    <div class="sign">
      <div>${esc(place)} ……………</div>
      <div>${esc(L.ordonnateurSign)}</div>
      <div class="code">${esc(doc.ordonnateurCode)}</div>
    </div>
  </footer>
</section>`;
}

/** Printable area = A3 landscape − 10mm margins (FR3). */
const CSS = `
${pageGeometryCss('a3-landscape')}
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: Arial, "Segoe UI", Tahoma, sans-serif;
  font-size: 8pt;
  color: #000;
  background: #fff;
}
.page { direction: rtl; }
.page.break { page-break-after: always; break-after: page; }
.lang-fr .page { direction: ltr; }
.hdr {
  display: grid;
  grid-template-columns: 1.1fr 1fr;
  gap: 8px;
  margin-bottom: 6px;
}
.hdr-title {
  font-size: 14pt;
  font-weight: 700;
  text-align: center;
  line-height: 1.25;
}
.hdr-org {
  text-align: right;
  font-weight: 700;
  font-size: 10pt;
  line-height: 1.3;
}
.lang-fr .hdr-org { text-align: left; }
.hdr-org .wilaya { text-decoration: underline; }
.meta {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 0;
  margin-bottom: 4px;
}
.meta .box {
  border: 1px solid #000;
  margin: -1px 0 0 -1px;
  padding: 3px 4px;
  text-align: center;
  min-height: 28px;
  font-size: 7.5pt;
}
.meta .box.wide { grid-column: span 2; }
.meta .lab { font-weight: 700; font-size: 7pt; }
table.body {
  width: 100%;
  border-collapse: collapse;
  font-size: 7pt;
}
table.body th, table.body td {
  border: 1px solid #000;
  padding: 2px 3px;
  vertical-align: middle;
}
table.body th {
  font-weight: 700;
  text-align: center;
  background: #f5f5f5;
}
table.body th.chap { font-size: 6.5pt; line-height: 1.2; }
table.body th.chap .chap-code { font-size: 7pt; }
thead { display: table-header-group; }
tfoot, .foot { break-inside: avoid; page-break-inside: avoid; }
td.num { text-align: left; font-variant-numeric: tabular-nums; white-space: nowrap; }
.lang-fr td.num { text-align: right; }
td.n, td.st, td.idx { text-align: center; }
td.name { text-align: right; max-width: 40mm; }
.lang-fr td.name { text-align: left; }
td.acc { font-family: Consolas, monospace; font-size: 6.5pt; }
td.empty { text-align: center; }
tr.tot td { font-weight: 700; }
tr.tot.emp td { background: #fafafa; }
.foot {
  display: grid;
  direction: ltr;
  grid-template-columns: 2fr 1fr;
  gap: 12px;
  margin-top: 8px;
  font-size: 10pt;
  font-weight: 700;
}
${AMOUNT_WORDS_CSS}
.sign { text-align: center; direction: rtl; }
.lang-fr .sign { direction: ltr; }
.sign .code { margin-top: 6px; }
`;

export function buildPaieListHtml(
  docs: PaieListDocument[],
  locale: DocumentLocale = 'ar',
): string {
  if (docs.length === 0) return '';
  const pages = docs
    .map((d, i) => docPageHtml(d, locale, i < docs.length - 1, i + 1))
    .join('\n');
  const langClass = locale === 'fr' ? ' lang-fr' : '';
  return `<!DOCTYPE html>
<html lang="${locale}" dir="${locale === 'fr' ? 'ltr' : 'rtl'}">
<head>
<meta charset="utf-8"/>
<title>${locale === 'fr' ? 'Liste de paie' : 'قائمة التسديد'}</title>
<style>${CSS}</style>
</head>
<body class="${langClass.trim()}">
${printPaperHintHtml(locale, 'a3-landscape')}
${pages}
</body>
</html>`;
}
