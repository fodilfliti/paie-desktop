/**
 * HTML for سند الإيرادات COS — r_cos.fr3 (A4 portrait, employee rows).
 * TD R3: same A4 portrait geometry as CNAS (`r_cos.fr3`).
 */
import type { CosDocument, CosGlobalDocument } from './cos';
import { cosLabels } from './cosFr3';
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

function docPageHtml(doc: CosDocument, locale: DocumentLocale, pageBreak: boolean): string {
  const fr = locale === 'fr';
  const L = cosLabels(locale);
  const ministry = fr ? doc.org.ministry_fr : doc.org.ministry_ar;
  const office = fr ? doc.org.office_fr : doc.org.office_ar;
  const place = fr ? doc.org.place_fr : doc.org.place_ar;
  const employees = fr ? doc.employeesLabel_fr : doc.employeesLabel_ar;
  const words = fr ? doc.amountInWords_fr : doc.amountInWords_ar;
  const placeLine = fr
    ? `${place}, le ……………`
    : `...............: ${place} في`;

  const rows = doc.rows
    .map(
      (r) => `<tr>
      <td class="mat">${esc(r.matricule)}</td>
      <td class="name">${esc(r.fullName)}</td>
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
    ${
      (fr ? doc.subject_fr : doc.subject_ar)
        ? `<span>${esc((fr ? doc.subject_fr : doc.subject_ar) ?? '')}</span>`
        : ''
    }
  </div>`
      : ''
  }

  <div class="banner"><strong>${esc(L.individualSubs)}</strong></div>

  <div class="meta-row acc-row">
    <div class="box acc">${esc(L.accountNo)}</div>
    <div class="box mo">${esc(L.month)}</div>
    <div class="box sh">${esc(L.sheetNo)}</div>
  </div>
  <div class="meta-row acc-row vals">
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

  <table class="body">
    <thead>
      <tr>
        <th>${esc(L.registrationNo)}</th>
        <th>${esc(L.fullName)}</th>
        <th>${esc(L.amount)}</th>
      </tr>
    </thead>
    <tbody>
      ${rows}
      <tr class="tot">
        <td colspan="2"></td>
        <td class="num">${esc(fmtDa(doc.total))}</td>
      </tr>
    </tbody>
  </table>

  ${amountWordsLineHtml(L.amountInWordsPrefix, words, fr ? 'fr' : 'ar', esc)}

  <footer class="foot">
    <div>${esc(placeLine)}</div>
    <div>${esc(L.ordonnateurSign)}</div>
  </footer>
  <div class="channel">${esc(doc.channel)} · ${doc.headcount}</div>
</section>`;
}

function globalPageHtml(
  doc: CosGlobalDocument,
  locale: DocumentLocale,
  pageBreak: boolean,
): string {
  const fr = locale === 'fr';
  const L = cosLabels(locale);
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

  <div class="meta-row acc-row">
    <div class="box acc">${esc(L.accountNo)}</div>
    <div class="box mo">${esc(L.month)}</div>
    <div class="box sh">${esc(L.sheetNo)}</div>
  </div>
  <div class="meta-row acc-row vals">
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
    <div class="row"><span>${esc(L.osAmount)}</span><strong>${esc(fmtDa(doc.os))}</strong></div>
    <div class="row"><span>${esc(L.ninePct)}</span><strong>${esc(fmtDa(doc.ninePct))}</strong></div>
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
  margin-bottom: 6px;
}
.hdr .republic { font-size: calc(12pt + 4px); text-decoration: underline; font-weight: 700; }
.hdr .republic-fr { font-size: calc(9.5pt + 4px); font-weight: 700; letter-spacing: 0.02em; }
.hdr .min, .hdr .off { font-size: 11pt; text-decoration: underline; text-align: right; }
.lang-fr .hdr .min, .lang-fr .hdr .off { text-align: left; }
.hdr .wilaya { margin-top: 2px; text-decoration: underline; }
.title {
  text-align: center;
  font-size: 18pt;
  font-weight: 700;
  text-decoration: underline;
  margin: 8px 0 10px;
}
.meta-row {
  display: grid;
  grid-template-columns: 0.7fr 0.7fr 2.2fr 0.9fr 0.7fr;
  gap: 0;
}
.meta-row.acc-row {
  grid-template-columns: 2.4fr 1.8fr 0.8fr;
}
.meta-row.lolf {
  grid-template-columns: 1fr 1fr;
}
.meta-row .box {
  border: 1px solid #000;
  border-left: none;
  padding: 5px 4px;
  text-align: center;
  font-weight: 700;
  font-size: 9.5pt;
  min-height: 24px;
}
.meta-row .box:first-child { border-left: 1px solid #000; }
.lang-fr .meta-row .box { border-left: 1px solid #000; border-right: none; }
.lang-fr .meta-row .box:last-child { border-right: 1px solid #000; }
.meta-row.vals .box { font-weight: 400; border-top: none; }
.banner {
  border: 1px solid #000;
  border-top: none;
  text-align: center;
  padding: 7px;
  font-size: 14pt;
}
.ded-line {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin: 10px 0;
  font-weight: 700;
  font-size: 10pt;
}
.ded-line .gap { flex: 1; min-width: 40px; border-bottom: 1px dotted #000; }
.ded-line .est { flex-shrink: 0; white-space: nowrap; }
.ded-line .amt { min-width: 90px; text-align: center; }
table.body {
  width: 100%;
  border-collapse: collapse;
  margin-bottom: 8px;
}
thead { display: table-header-group; }
table.body th, table.body td {
  border: 1px solid #000;
  padding: 4px 6px;
  font-size: 10pt;
}
table.body th { font-weight: 700; text-align: center; }
table.body td.mat { text-align: center; width: 18%; font-weight: 700; }
table.body td.name { text-align: right; font-weight: 700; }
.lang-fr table.body td.name { text-align: left; }
table.body td.num {
  text-align: center;
  width: 18%;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
table.body tr.tot td { font-weight: 700; }
${AMOUNT_WORDS_CSS}
.words {
  border: 1px solid #000;
  padding: 8px 10px;
  font-size: 11pt;
  margin-bottom: 8px;
}
.foot {
  display: flex;
  justify-content: space-between;
  border: 1px solid #000;
  padding: 8px 12px;
  font-weight: 700;
}
.channel {
  margin-top: 6px;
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
.amounts {
  border: 1px solid #000;
  padding: 12px 16px;
  margin: 8px 0;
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
.amounts .words {
  margin-top: 28px;
  font-size: 12pt;
}
@media print {
  body { background: #fff; }
}
`;

export function buildCosHtml(
  docs: CosDocument | CosDocument[],
  locale: DocumentLocale = 'ar',
): string {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return '';
  const pages = list
    .map((d, i) => docPageHtml(d, locale, i < list.length - 1))
    .join('\n');
  const title = locale === 'fr' ? 'Titre de recettes (COS)' : 'سند الإيرادات (أعمال اجتماعية)';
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

export function buildCosGlobalHtml(
  docs: CosGlobalDocument | CosGlobalDocument[],
  locale: DocumentLocale = 'ar',
): string {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return '';
  const pages = list
    .map((d, i) => globalPageHtml(d, locale, i < list.length - 1))
    .join('\n');
  const title =
    locale === 'fr'
      ? 'Titre de recettes (COS) — global'
      : 'سند الإيرادات (أعمال اجتماعية) — شامل';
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
