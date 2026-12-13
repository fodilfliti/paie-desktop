/**
 * R6 HTML — شهادة أداء الخدمة, A4 portrait, compact header.
 */
import type { TresorChahadatAdaaDocument } from './tresorChahadatAdaa';
import {
  fillChahadatBody,
  tresorChahadatLabels,
} from './tresorChahadatAdaa';
import type { DocumentLocale } from './decompteHtml';
import { pageGeometryCss } from '../print/pageGeometry';
import {
  buildTresorFormHeaderHtml,
  TRESOR_FORM_HEADER_CSS,
} from './tresorFormHeaderHtml';

function esc(s: string | undefined | null): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function docPageHtml(doc: TresorChahadatAdaaDocument, locale: DocumentLocale): string {
  const fr = locale === 'fr';
  const L = tresorChahadatLabels(locale);
  const republic = fr ? doc.org.republic_fr : doc.org.republic_ar;
  const employees = fr ? doc.employeesLabel_fr : doc.employeesLabel_ar;
  const mode = fr ? doc.paymentMode_fr : doc.paymentMode_ar;
  const subject = fr ? doc.subject_fr : doc.subject_ar;
  const bank = fr ? doc.bankLabel_fr : doc.bankLabel_ar;
  const certifier = fr ? doc.certifier_fr : doc.certifier_ar;
  const medium = fr ? doc.paymentMedium_fr : doc.paymentMedium_ar;
  const place = fr ? doc.org.place_fr : doc.org.place_ar;

  const bodyMain = fillChahadatBody(L.body, {
    certifier,
    medium,
    articles: doc.articleCodes,
    mandatNo: doc.mandatNo,
    mandatDate: doc.mandatDate,
  });

  const header = buildTresorFormHeaderHtml({
    title: '',
    titleSub: '',
    republic,
    org: doc.org,
    locale,
    year: doc.year,
    month: doc.month,
    printDate: doc.printDate,
    ordonnateurCode: doc.ordonnateurCode,
    ordonnateurImputation: doc.ordonnateurImputation,
    employeesLabel: employees,
    subject,
    paymentMode: mode,
    paymentCount: '',
    bankLabel: bank,
    pack: doc.pack,
    headerMode: 'compact',
    showMidTable: false,
  });

  return `<section class="page">
  ${header}
  <h1 class="cert-title">${esc(L.title)}</h1>
  <div class="body-text">
    <p>${esc(bodyMain)}</p>
    <p class="close">${esc(L.closing)}</p>
  </div>
  <footer class="foot">
    <div class="place">${esc(place)} ${esc(L.placeOn)}: ${esc(doc.mandatDate)}</div>
    <div class="sign">
      <div>${esc(L.ordonnateurSign)}</div>
      <div class="code">${esc(doc.ordonnateurCode)}</div>
    </div>
  </footer>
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
.lang-fr .page { direction: ltr; }
${TRESOR_FORM_HEADER_CSS}
.cert-title {
  text-align: center;
  font-size: 24pt;
  font-weight: 700;
  text-decoration: underline;
  margin: 8mm 0 6mm;
}
.body-text {
  font-size: 16pt;
  line-height: 1.85;
  text-align: justify;
  margin: 0 4mm;
}
.body-text p { margin: 0 0 5mm; }
.body-text .close { font-weight: 700; text-align: center; margin-top: 4mm; }
.foot {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-top: 14mm;
  font-size: 10pt;
  font-weight: 700;
}
.lang-fr .foot { flex-direction: row-reverse; }
.sign { text-align: center; min-width: 45mm; }
.sign .code { margin-top: 8mm; }
`;

export function buildTresorChahadatAdaaHtml(
  doc: TresorChahadatAdaaDocument,
  locale: DocumentLocale = 'ar',
): string {
  const page = docPageHtml(doc, locale);
  const langClass = locale === 'fr' ? ' lang-fr' : '';
  return `<!DOCTYPE html>
<html lang="${locale}" dir="${locale === 'fr' ? 'ltr' : 'rtl'}">
<head>
<meta charset="utf-8"/>
<title>${locale === 'fr' ? 'Attestation de service fait' : 'شهادة أداء الخدمة'}</title>
<style>${CSS}</style>
</head>
<body class="${langClass.trim()}">
${page}
</body>
</html>`;
}
