/**
 * HTML for سند الإيرادات — r_cnas_global.fr3 (A4 portrait).
 * TD R3: same geometry as standalone CNAS (210×297, margins 10 mm). Not tractor A3.
 */
import type { CnasDetailDocument, CnasDocument } from './cnas';
import { cnasLabels } from './cnasFr3';
import type { DocumentLocale } from './decompteHtml';
import {
  AMOUNT_WORDS_CSS,
  amountWordsLineHtml,
  normalizeAmountWordsLabel,
} from './amountWordsLine';
import { pageGeometryCss } from '../print/pageGeometry';
import { tresorRepublicHeaderHtml } from './tresorFormHeaderHtml';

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

function docPageHtml(doc: CnasDocument, locale: DocumentLocale, pageBreak: boolean): string {
  const fr = locale === 'fr';
  const L = cnasLabels(locale);
  const ministry = fr ? doc.org.ministry_fr : doc.org.ministry_ar;
  const office = fr ? doc.org.office_fr : doc.org.office_ar;
  const place = fr ? doc.org.place_fr : doc.org.place_ar;
  const employees = fr ? doc.employeesLabel_fr : doc.employeesLabel_ar;
  const words = fr ? doc.amountInWords_fr : doc.amountInWords_ar;
  const placeLine = fr
    ? `${place}, le ……………`
    : `...............: ${place} في`;

  return `<section class="page${pageBreak ? ' break' : ''}">
  <header class="hdr">
    ${tresorRepublicHeaderHtml(doc.org)}
    <div class="min">${esc(ministry)}</div>
    <div class="off">${esc(office)}</div>
    <div class="wilaya">${esc(place)}</div>
  </header>
  <h1 class="title">${esc(L.title)}</h1>

  <div class="meta-row">
    <div class="box">${esc(L.branch)}</div>
    <div class="box wide">${esc(L.employeesSection)}</div>
    <div class="box">${esc(L.ordonnateur)}</div>
    <div class="box">${esc(L.chapter)}</div>
    <div class="box">${esc(L.model)}</div>
  </div>
  <div class="meta-row vals">
    <div class="box"></div>
    <div class="box wide"><strong>${esc(employees)}</strong></div>
    <div class="box"><strong>${esc(doc.ordonnateurCode)}</strong></div>
    <div class="box"><strong>${esc(doc.chapitre)}</strong></div>
    <div class="box"></div>
  </div>
  <div class="meta-row lolf">
    <div class="box">${esc(L.activity)}</div>
    <div class="box">${esc(L.subActivity)}</div>
  </div>
  <div class="meta-row vals lolf">
    <div class="box"><strong>${esc(fr ? doc.activity_fr : doc.activity_ar)}</strong></div>
    <div class="box"><strong>${esc(doc.subActivity)}</strong></div>
  </div>
  ${
    doc.mandatNo
      ? `<div class="pack-meta" dir="${fr ? 'ltr' : 'rtl'}">
    <span>${esc(fr ? 'N° mandat' : 'رقم الحوالة')}: <strong>${esc(doc.mandatNo)}</strong></span>
    ${doc.mandatDate ? `<span>${esc(fr ? 'Date' : 'التاريخ')}: <strong>${esc(doc.mandatDate)}</strong></span>` : ''}
    ${
      (fr ? doc.subject_fr : doc.subject_ar)
        ? `<span>${esc((fr ? doc.subject_fr : doc.subject_ar) ?? '')}</span>`
        : ''
    }
  </div>`
      : ''
  }

  <div class="banner"><strong>${esc(L.individualSubs)}</strong></div>
  <div class="banner sub"></div>

  <div class="meta-row">
    <div class="box acc">${esc(L.accountNo)}</div>
    <div class="box mo">${esc(L.month)}</div>
    <div class="box sh">${esc(L.sheetNo)}</div>
  </div>
  <div class="meta-row vals">
    <div class="box acc"><strong>${esc(doc.accountNo)}</strong></div>
    <div class="box mo"><strong>${esc(doc.periodLabel.trim())}</strong></div>
    <div class="box sh"></div>
  </div>

  <div class="ded-line" dir="${fr ? 'ltr' : 'rtl'}">
    <span>${esc(L.deductionLine)}</span>
    <span class="gap"></span>
    <span class="est">${esc(normalizeAmountWordsLabel(L.amountEstimate, fr ? 'fr' : 'ar'))}</span>
    <span class="amt">${esc(fmtDa(doc.total))}</span>
  </div>

  <div class="amounts">
    <div class="row"><span>${esc(L.headcount)}</span><strong>${doc.headcount}</strong></div>
    <div class="row"><span>${esc(L.ssAmount)}</span><strong>${esc(fmtDa(doc.ss))}</strong></div>
    <div class="row"><span>${esc(L.employerShare)}</span><strong>${esc(fmtDa(doc.patronal))}</strong></div>
    <div class="row tot"><span>${esc(L.total)}</span><strong>${esc(fmtDa(doc.total))}</strong></div>
    ${amountWordsLineHtml(L.amountInWordsPrefix, words, fr ? 'fr' : 'ar', esc)}
  </div>

  <footer class="foot">
    <div>${esc(placeLine)}</div>
    <div>${esc(L.ordonnateurSign)}</div>
  </footer>
  <div class="channel">${esc(doc.channel)}</div>
</section>`;
}

const CSS = `
${pageGeometryCss('a4-portrait')}
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: Arial, "Segoe UI", Tahoma, sans-serif;
  font-size: 11pt;
  color: #000;
  background: #fff;
}
.page {
  direction: rtl;
  max-width: none;
}
.page.break { page-break-after: always; }
.lang-fr .page { direction: ltr; }
.hdr {
  text-align: center;
  font-weight: 700;
  line-height: 1.35;
  margin-bottom: 8px;
}
.hdr .republic { font-size: calc(13pt + 4px); text-decoration: underline; font-weight: 700; }
.hdr .republic-fr { font-size: calc(9.5pt + 4px); font-weight: 700; letter-spacing: 0.02em; }
.hdr .min, .hdr .off { font-size: 12pt; text-decoration: underline; text-align: right; }
.lang-fr .hdr .min, .lang-fr .hdr .off { text-align: left; }
.hdr .wilaya { margin-top: 4px; text-decoration: underline; }
.title {
  text-align: center;
  font-size: 20pt;
  font-weight: 700;
  text-decoration: underline;
  margin: 12px 0 14px;
}
.meta-row {
  display: grid;
  grid-template-columns: 0.7fr 0.7fr 2.2fr 0.9fr 0.7fr;
  gap: 0;
}
.meta-row .box {
  border: 1px solid #000;
  border-left: none;
  padding: 6px 4px;
  text-align: center;
  font-weight: 700;
  font-size: 10pt;
  min-height: 28px;
}
.meta-row .box:first-child { border-left: 1px solid #000; }
.lang-fr .meta-row .box { border-left: 1px solid #000; border-right: none; }
.lang-fr .meta-row .box:last-child { border-right: 1px solid #000; }
.meta-row .wide { grid-column: span 1; }
.meta-row.vals .box { font-weight: 400; border-top: none; }
.meta-row.lolf {
  grid-template-columns: 1fr 1fr;
}
.meta-row:has(.acc) {
  grid-template-columns: 2.4fr 1.8fr 0.8fr;
  margin-top: 0;
}
.banner {
  border: 1px solid #000;
  border-top: none;
  text-align: center;
  padding: 8px;
  font-size: 14pt;
}
.banner.sub { min-height: 28px; border-top: none; }
.ded-line {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin: 14px 0;
  font-weight: 700;
  font-size: 10pt;
}
.ded-line .gap { flex: 1; min-width: 40px; border-bottom: 1px dotted #000; }
.ded-line .est { flex-shrink: 0; white-space: nowrap; }
.ded-line .amt { min-width: 90px; text-align: center; }
.amounts {
  border: 1px solid #000;
  padding: 12px 16px;
  min-height: 90mm;
}
.amounts .row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  align-items: center;
  gap: 16px;
  margin: 10px 0;
  font-weight: 700;
  font-size: 12pt;
}
.amounts .row span { text-align: start; }
.amounts .row strong { text-align: center; }
.amounts .row.tot { margin-top: 18px; }
${AMOUNT_WORDS_CSS}
.amounts .words {
  margin-top: 28px;
  font-size: 12pt;
}
.foot {
  display: flex;
  justify-content: space-between;
  margin-top: 12px;
  border: 1px solid #000;
  padding: 10px 14px;
  font-weight: 700;
}
/* Detail pages: blank band under the 15-row table for stamp/check — no border box. */
.sign-blank {
  margin-top: 6mm;
  min-height: 32mm;
}
.channel {
  margin-top: 8px;
  text-align: center;
  font-size: 9pt;
  color: #444;
}
.pack-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin: 6px 0 8px;
  font-size: 9pt;
  border: 1px solid #000;
  padding: 4px 8px;
}
table.body {
  width: 100%;
  border-collapse: collapse;
  margin-bottom: 8px;
}
table.body th, table.body td {
  border: 1px solid #000;
  padding: 4px 6px;
  font-size: 10pt;
}
table.body th { font-weight: 700; text-align: center; }
table.body td.name { text-align: right; font-weight: 700; }
.lang-fr table.body td.name { text-align: left; }
table.body td.idx { text-align: center; width: 22%; font-weight: 700; }
table.body td.num {
  text-align: center;
  width: 18%;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
table.body tr.tot td { font-weight: 700; }
.words {
  border: 1px solid #000;
  padding: 8px 10px;
  font-size: 11pt;
  margin-bottom: 8px;
}
@media print {
  body { background: #fff; }
  .page { min-height: auto; }
}
`;

export function buildCnasHtml(
  docs: CnasDocument | CnasDocument[],
  locale: DocumentLocale = 'ar',
): string {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return '';
  const pages = list
    .map((d, i) => docPageHtml(d, locale, i < list.length - 1))
    .join('\n');
  const title = locale === 'fr' ? 'Titre de recettes' : 'سند الإيرادات';
  const dir = locale === 'fr' ? 'ltr' : 'rtl';
  return `<!DOCTYPE html>
<html lang="${locale}" dir="${dir}">
<head>
<meta charset="utf-8"/>
<title>${esc(title)}</title>
<style>${CSS}</style>
</head>
<body class="lang-${locale}">
${pages}
</body>
</html>`;
}

function detailPageHtml(
  doc: CnasDetailDocument,
  locale: DocumentLocale,
  pageBreak: boolean,
): string {
  const fr = locale === 'fr';
  const L = cnasLabels(locale);
  const ministry = fr ? doc.org.ministry_fr : doc.org.ministry_ar;
  const office = fr ? doc.org.office_fr : doc.org.office_ar;
  const place = fr ? doc.org.place_fr : doc.org.place_ar;
  const employees = fr ? doc.employeesLabel_fr : doc.employeesLabel_ar;
  const words = fr ? doc.amountInWords_fr : doc.amountInWords_ar;

  const rows = doc.rows
    .map(
      (r) => `<tr>
      <td class="name">${esc(r.fullName)}</td>
      <td class="idx">${esc(r.indexNo)}</td>
      <td class="num">${esc(fmtDa(r.amount))}</td>
    </tr>`,
    )
    .join('\n');

  return `<section class="page${pageBreak ? ' break' : ''}">
  <header class="hdr">
    ${tresorRepublicHeaderHtml(doc.org)}
    <div class="min">${esc(ministry)}</div>
    <div class="off">${esc(office)}</div>
    <div class="wilaya">${esc(place)}</div>
  </header>
  <h1 class="title">${esc(L.title)}</h1>

  <div class="meta-row">
    <div class="box">${esc(L.branch)}</div>
    <div class="box wide">${esc(L.employeesSection)}</div>
    <div class="box">${esc(L.ordonnateur)}</div>
    <div class="box">${esc(L.chapter)}</div>
    <div class="box">${esc(L.model)}</div>
  </div>
  <div class="meta-row vals">
    <div class="box"></div>
    <div class="box wide"><strong>${esc(employees)}</strong></div>
    <div class="box"><strong>${esc(doc.ordonnateurCode)}</strong></div>
    <div class="box"><strong>${esc(doc.chapitre)}</strong></div>
    <div class="box"></div>
  </div>
  ${
    doc.mandatNo
      ? `<div class="pack-meta" dir="${fr ? 'ltr' : 'rtl'}">
    <span>${esc(fr ? 'N° mandat' : 'رقم الحوالة')}: <strong>${esc(doc.mandatNo)}</strong></span>
    ${doc.mandatDate ? `<span>${esc(fr ? 'Date' : 'التاريخ')}: <strong>${esc(doc.mandatDate)}</strong></span>` : ''}
  </div>`
      : ''
  }

  <div class="banner"><strong>${esc(L.individualSubs)}</strong></div>

  <div class="meta-row">
    <div class="box acc">${esc(L.accountNo)}</div>
    <div class="box mo">${esc(L.month)}</div>
    <div class="box sh">${esc(L.sheetNo)}</div>
  </div>
  <div class="meta-row vals">
    <div class="box acc"><strong>${esc(doc.accountNo)}</strong></div>
    <div class="box mo"><strong>${esc(doc.periodLabel.trim())}</strong></div>
    <div class="box sh"><strong>${esc(String(doc.pageNo))}</strong></div>
  </div>

  <table class="body">
    <thead>
      <tr>
        <th>${esc(L.fullName)}</th>
        <th>${esc(L.indexPoints)}</th>
        <th>${esc(L.amount)}</th>
      </tr>
    </thead>
    <tbody>
      ${rows}
      <tr class="tot">
        <td colspan="2">${esc(L.total)}</td>
        <td class="num">${esc(fmtDa(doc.total))}</td>
      </tr>
    </tbody>
  </table>

  ${
    doc.showAmountWords
      ? amountWordsLineHtml(L.amountInWordsPrefix, words, fr ? 'fr' : 'ar', esc)
      : ''
  }

  <div class="sign-blank" aria-hidden="true"></div>
  <div class="channel">${esc(doc.channel)}</div>
</section>`;
}

export function buildCnasDetailHtml(
  docs: CnasDetailDocument | CnasDetailDocument[],
  locale: DocumentLocale = 'ar',
): string {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return '';
  const pages = list
    .map((d, i) => detailPageHtml(d, locale, i < list.length - 1))
    .join('\n');
  const title =
    locale === 'fr' ? 'Titre de recettes — détail' : 'سند الإيرادات — تفصيل';
  const dir = locale === 'fr' ? 'ltr' : 'rtl';
  return `<!DOCTYPE html>
<html lang="${locale}" dir="${dir}">
<head>
<meta charset="utf-8"/>
<title>${esc(title)}</title>
<style>${CSS}</style>
</head>
<body class="lang-${locale}">
${pages}
</body>
</html>`;
}
