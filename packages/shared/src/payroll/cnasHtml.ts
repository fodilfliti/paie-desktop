/**
 * HTML for سند الإيرادات — r_cnas_global.fr3 (A4 portrait).
 * Header = shared Trésor form (R4-style); account in mid table; amounts / words.
 */
import type { CnasDetailDocument, CnasDocument } from './cnas';
import { cnasLabels } from './cnasFr3';
import type { DocumentLocale } from './decompteHtml';
import { AMOUNT_WORDS_CSS, amountWordsLineHtml } from './amountWordsLine';
import { pageGeometryCss } from '../print/pageGeometry';
import {
  buildSanadAccountMetaTableHtml,
  buildSanadFormHeaderHtml,
  SANAD_ACCOUNT_META_CSS,
  TRESOR_FORM_HEADER_CSS,
} from './tresorFormHeaderHtml';
import { paymentModeLabel } from './tresorSlices';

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

function sanadHeader(
  doc: Pick<
    CnasDocument,
    | 'org'
    | 'year'
    | 'month'
    | 'printDate'
    | 'ordonnateurCode'
    | 'employeesLabel_ar'
    | 'employeesLabel_fr'
    | 'subject_ar'
    | 'subject_fr'
    | 'mandatNo'
    | 'mandatDate'
    | 'channel'
    | 'meta'
    | 'accountNo'
  >,
  locale: DocumentLocale,
  title: string,
  pageNo?: number,
): string {
  const fr = locale === 'fr';
  const employees = fr ? doc.employeesLabel_fr : doc.employeesLabel_ar;
  const subject = (fr ? doc.subject_fr : doc.subject_ar) ?? '';
  // CNAS 9% deductions settle through the Trésor only, regardless of salary channel.
  const mode = paymentModeLabel('TRESOR', fr ? 'fr' : 'ar');
  const L = cnasLabels(locale);
  return buildSanadFormHeaderHtml({
    title,
    titleSub: L.titleSub,
    org: doc.org,
    locale,
    year: doc.year,
    month: doc.month,
    printDate: doc.printDate,
    ordonnateurCode: doc.ordonnateurCode,
    employeesLabel: employees,
    subject,
    paymentMode: mode,
    bankLabel: mode,
    accountNo: doc.accountNo,
    mandatNo: doc.mandatNo,
    mandatDate: doc.mandatDate,
    meta: doc.meta,
    pageNo,
  });
}

function docPageHtml(
  doc: CnasDocument,
  locale: DocumentLocale,
  pageBreak: boolean,
  pnGroup?: string,
): string {
  const fr = locale === 'fr';
  const L = cnasLabels(locale);
  const place = fr ? doc.org.place_fr : doc.org.place_ar;
  const words = fr ? doc.amountInWords_fr : doc.amountInWords_ar;
  const placeLine = fr
    ? `${place}, le ……………`
    : `${place} في : ...............`;
  const groupAttr = pnGroup ? ` data-pn-group="${pnGroup}"` : '';

  return `<section class="page fill${pageBreak ? ' break' : ''}"${groupAttr}>
  ${sanadHeader(doc, locale, L.title)}

  <div class="banner"><strong>${esc(L.individualSubs)}</strong></div>
  ${buildSanadAccountMetaTableHtml({
    accountLabel: L.accountNo,
    monthLabel: L.month,
    sheetLabel: L.sheetNo,
    accountNo: doc.accountNo,
    period: doc.periodLabel,
    escFn: esc,
  })}

  <div class="body-grow">
    <div class="amounts">
      <div class="row"><span>${esc(L.headcount)}</span><strong>${doc.headcount}</strong></div>
      <div class="row"><span>${esc(L.ssAmount)}</span><strong>${esc(fmtDa(doc.ss))}</strong></div>
      <div class="row tot"><span>${esc(L.total)}</span><strong>${esc(fmtDa(doc.total))}</strong></div>
      ${amountWordsLineHtml(L.amountInWordsPrefix, words, fr ? 'fr' : 'ar', esc)}
    </div>
  </div>

  <footer class="foot">
    <div class="place">${esc(placeLine)}</div>
    <div class="stamp" aria-hidden="true"></div>
  </footer>
</section>`;
}

const CSS = `
${pageGeometryCss('a4-portrait')}
${TRESOR_FORM_HEADER_CSS}
${SANAD_ACCOUNT_META_CSS}
${AMOUNT_WORDS_CSS}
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
/* Short-body forms: stretch content so the sheet does not look empty. */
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
  margin: 6mm 0;
}
.page.fill .foot { margin-top: auto; padding-top: 8mm; }
.banner {
  border: 1px solid #000;
  text-align: center;
  padding: 8px;
  font-size: 13pt;
  margin-top: 4mm;
}
.amounts {
  border: 1px solid #000;
  padding: 14px 18px;
  margin: 8px 0;
}
.amounts .row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  align-items: center;
  gap: 16px;
  margin: 7mm 0;
  font-weight: 700;
  font-size: 13pt;
}
.amounts .row span { text-align: start; }
.amounts .row strong { text-align: center; }
.amounts .row.tot { margin-top: 10mm; }
.foot {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin-top: 24px;
  font-weight: 700;
  direction: inherit;
}
.foot .place { text-align: center; }
.foot .stamp { min-width: 45mm; min-height: 28mm; }
table.body {
  width: 100%;
  border-collapse: collapse;
  margin-top: 8px;
  font-size: 10pt;
}
table.body th, table.body td {
  border: 1px solid #000;
  padding: 4px 6px;
}
table.body th { font-weight: 700; text-align: center; }
table.body .num { text-align: center; font-variant-numeric: tabular-nums; }
table.body .idx { text-align: center; width: 22%; }
table.body tr.tot td { font-weight: 700; }
.sign-blank { min-height: 28mm; }
@media print {
  body { background: #fff; }
  .page { min-height: auto; }
}
`;

function wrapCnasHtml(pages: string, locale: DocumentLocale, title: string): string {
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
  return wrapCnasHtml(pages, locale, title);
}

/**
 * One print document: سند pages then تفصيل pages (page-break between).
 * Use when both reports are selected so the user prints once.
 */
export function buildCnasBundleHtml(
  sanadDocs: CnasDocument | CnasDocument[],
  detailDocs: CnasDetailDocument | CnasDetailDocument[],
  locale: DocumentLocale = 'ar',
): string {
  const sanad = Array.isArray(sanadDocs) ? sanadDocs : [sanadDocs];
  const detail = Array.isArray(detailDocs) ? detailDocs : [detailDocs];
  if (sanad.length === 0 && detail.length === 0) return '';
  if (sanad.length === 0) return buildCnasDetailHtml(detail, locale);
  if (detail.length === 0) return buildCnasHtml(sanad, locale);
  const pages = [
    ...sanad.map((d, i) =>
      docPageHtml(d, locale, i < sanad.length - 1 || detail.length > 0, 'global'),
    ),
    ...detail.map((d, i) => detailPageHtml(d, locale, i < detail.length - 1, 'detail')),
  ].join('\n');
  const title =
    locale === 'fr'
      ? 'Titre de recettes + détail'
      : 'سند الإيرادات + تفصيل';
  return wrapCnasHtml(pages, locale, title);
}

function detailPageHtml(
  doc: CnasDetailDocument,
  locale: DocumentLocale,
  pageBreak: boolean,
  pnGroup?: string,
): string {
  const fr = locale === 'fr';
  const L = cnasLabels(locale);
  const words = fr ? doc.amountInWords_fr : doc.amountInWords_ar;
  const groupAttr = pnGroup ? ` data-pn-group="${pnGroup}"` : '';

  const rows = doc.rows
    .map(
      (r) => `<tr>
      <td class="name">${esc(r.fullName)}</td>
      <td class="idx">${esc(r.indexNo)}</td>
      <td class="num">${esc(fmtDa(r.amount))}</td>
    </tr>`,
    )
    .join('\n');

  return `<section class="page${pageBreak ? ' break' : ''}"${groupAttr}>
  ${sanadHeader(doc, locale, L.title, doc.pageNo)}

  <div class="banner"><strong>${esc(L.individualSubs)}</strong></div>
  ${buildSanadAccountMetaTableHtml({
    accountLabel: L.accountNo,
    monthLabel: L.month,
    sheetLabel: L.sheetNo,
    accountNo: doc.accountNo,
    period: doc.periodLabel,
    sheetNo: String(doc.pageNo ?? ''),
    escFn: esc,
  })}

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
  return wrapCnasHtml(pages, locale, title);
}
