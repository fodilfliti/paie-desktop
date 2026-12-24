/**
 * HTML for سند الإيرادات COS — r_cos.fr3 (A4 portrait, employee rows).
 * Header = shared Trésor form; account in mid table; body = rows / amounts.
 */
import type { CosDocument, CosGlobalDocument } from './cos';
import { cosLabels } from './cosFr3';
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
    CosDocument,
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
): string {
  const fr = locale === 'fr';
  const employees = fr ? doc.employeesLabel_fr : doc.employeesLabel_ar;
  const subject = (fr ? doc.subject_fr : doc.subject_ar) ?? '';
  // COS / social deductions settle through the Trésor only, regardless of salary channel.
  const mode = paymentModeLabel('TRESOR', fr ? 'fr' : 'ar');
  const L = cosLabels(locale);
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
  });
}

const COS_ROWS_PER_PAGE = 20;

function docPageHtml(
  doc: CosDocument,
  locale: DocumentLocale,
  pageBreak: boolean,
  pnGroup?: string,
): string {
  const fr = locale === 'fr';
  const L = cosLabels(locale);
  const place = fr ? doc.org.place_fr : doc.org.place_ar;
  const words = fr ? doc.amountInWords_fr : doc.amountInWords_ar;
  const placeLine = fr
    ? `${place}, le ……………`
    : `${place} في : ...............`;
  const groupAttr = pnGroup ? ` data-pn-group="${pnGroup}"` : '';

  const chunks: Array<typeof doc.rows> = [];
  for (let i = 0; i < doc.rows.length; i += COS_ROWS_PER_PAGE) {
    chunks.push(doc.rows.slice(i, i + COS_ROWS_PER_PAGE));
  }
  if (chunks.length === 0) chunks.push([]);

  return chunks
    .map((chunk, ci) => {
      const isLast = ci === chunks.length - 1;
      const needsBreak = !isLast || pageBreak;
      const rows = chunk
        .map(
          (r) => `<tr>
      <td class="mat">${esc(r.matricule)}</td>
      <td class="name">${esc(r.fullName)}</td>
      <td class="num">${esc(fmtDa(r.amount))}</td>
    </tr>`,
        )
        .join('\n');
      const sparse = chunks.length === 1 && chunk.length <= 6;
      return `<section class="page${sparse ? ' fill' : ''}${needsBreak ? ' break' : ''}"${groupAttr}>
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
    <table class="body${sparse ? ' sparse' : ''}">
      <thead>
        <tr>
          <th>${esc(L.registrationNo)}</th>
          <th>${esc(L.fullName)}</th>
          <th>${esc(L.amount)}</th>
        </tr>
      </thead>
      <tbody>
        ${rows}${
          isLast
            ? `
        <tr class="tot">
          <td colspan="2"></td>
          <td class="num">${esc(fmtDa(doc.total))}</td>
        </tr>`
            : ''
        }
      </tbody>
    </table>

    ${isLast ? amountWordsLineHtml(L.amountInWordsPrefix, words, fr ? 'fr' : 'ar', esc) : ''}
  </div>

  ${
    isLast
      ? `<footer class="foot">
    <div class="place">${esc(placeLine)}</div>
    <div class="stamp" aria-hidden="true"></div>
  </footer>`
      : ''
  }
</section>`;
    })
    .join('\n');
}

function globalPageHtml(
  doc: CosGlobalDocument,
  locale: DocumentLocale,
  pageBreak: boolean,
  pnGroup?: string,
): string {
  const fr = locale === 'fr';
  const L = cosLabels(locale);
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
      <div class="row"><span>${esc(L.osAmount)}</span><strong>${esc(fmtDa(doc.os))}</strong></div>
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
  padding: 7px;
  font-size: 13pt;
  margin-top: 4mm;
}
table.body {
  width: 100%;
  border-collapse: collapse;
  margin-bottom: 8px;
}
table.body.sparse th,
table.body.sparse td {
  padding: 5mm 4px;
  font-size: 11pt;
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
.foot {
  display: flex;
  flex-direction: column;
  align-items: center;
  /* No box around the place/date line (same as CNAS / 25% sanad). */
  margin-top: 24px;
  font-weight: 700;
  direction: inherit;
}
.foot .place { text-align: center; }
.foot .stamp { min-width: 45mm; min-height: 22mm; }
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
.page.fill .foot .stamp { min-height: 28mm; }
@media print {
  body { background: #fff; }
}
`;

function wrapCosHtml(pages: string, locale: DocumentLocale, title: string): string {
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
  return wrapCosHtml(pages, locale, title);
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
  return wrapCosHtml(pages, locale, title);
}

/**
 * One print document: COS شامل pages then تفصيل list (page-break between).
 */
export function buildCosBundleHtml(
  globalDocs: CosGlobalDocument | CosGlobalDocument[],
  detailDocs: CosDocument | CosDocument[],
  locale: DocumentLocale = 'ar',
): string {
  const global = Array.isArray(globalDocs) ? globalDocs : [globalDocs];
  const detail = Array.isArray(detailDocs) ? detailDocs : [detailDocs];
  if (global.length === 0 && detail.length === 0) return '';
  if (global.length === 0) return buildCosHtml(detail, locale);
  if (detail.length === 0) return buildCosGlobalHtml(global, locale);
  const pages = [
    ...global.map((d, i) =>
      globalPageHtml(d, locale, i < global.length - 1 || detail.length > 0, 'global'),
    ),
    ...detail.map((d, i) => docPageHtml(d, locale, i < detail.length - 1, 'detail')),
  ].join('\n');
  const title =
    locale === 'fr'
      ? 'Titre de recettes (COS) + détail'
      : 'سند الإيرادات (أعمال اجتماعية) + تفصيل';
  return wrapCosHtml(pages, locale, title);
}
