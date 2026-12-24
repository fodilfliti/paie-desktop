/**
 * سند الإيرادات 25% — same form family as the 9% slice sanad (A4 portrait).
 * Shared Trésor header; body: employer 25% + total + words + footer.
 */
import type { TresorCnas25SanadDocument } from './tresorCnas25Sanad';
import type { DocumentLocale } from './decompteHtml';
import { AMOUNT_WORDS_CSS, amountWordsLineHtml } from './amountWordsLine';
import { pageGeometryCss } from '../print/pageGeometry';
import { CNAS_SS_EMPLOYER_RATE } from './cnasFr3';
import { paymentModeLabel } from './tresorSlices';
import {
  buildSanadAccountMetaTableHtml,
  buildSanadFormHeaderHtml,
  SANAD_ACCOUNT_META_CSS,
  TRESOR_FORM_HEADER_CSS,
} from './tresorFormHeaderHtml';

function esc(s: string | undefined | null): string {
  return String(s ?? '')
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

const L = {
  ar: {
    title: 'سند الإيرادات',
    /** 25% — employer contribution to CNAS. */
    subtitle: 'دفع مساهمة لهيئة الضمان الاجتماعي',
    individualSubs: 'دفع مساهمة لهيئة الضمان الاجتماعي',
    accountNo: 'رقم الحساب',
    month: 'الشهر',
    sheetNo: 'رقم الورقة',
    /** Arabic ٪ — Latin "%" often prints as «ç». */
    headcount: 'عدد الموظفين :',
    employerShare: `مساهمات صاحب العمل بنسبة ${Math.round(CNAS_SS_EMPLOYER_RATE * 100)}٪ :`,
    total: 'المجموع :',
    amountWords: 'يحدد هذا السند بمبلغ',
    placeOn: 'في',
  },
  fr: {
    title: 'Titre de recettes',
    subtitle: 'Paiement de la contribution à l’organisme de sécurité sociale',
    individualSubs: 'Paiement de la contribution à l’organisme de sécurité sociale',
    accountNo: 'N° de compte',
    month: 'Mois',
    sheetNo: 'N° feuille',
    headcount: 'Nombre d’agents :',
    employerShare: `Part patronale à ${Math.round(CNAS_SS_EMPLOYER_RATE * 100)} % :`,
    total: 'Total :',
    amountWords: 'Arrêté le présent titre à',
    placeOn: 'le',
  },
} as const;

const CSS = `
${pageGeometryCss('a4-portrait')}
${TRESOR_FORM_HEADER_CSS}
${SANAD_ACCOUNT_META_CSS}
${AMOUNT_WORDS_CSS}
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: Arial, "Segoe UI", Tahoma, sans-serif;
  font-size: 10.5pt;
  color: #000;
  background: #fff;
}
.page {
  direction: rtl;
  padding: 8mm;
  display: flex;
  flex-direction: column;
  min-height: 277mm;
}
.lang-fr .page { direction: ltr; }
.banner {
  border: 1px solid #000;
  text-align: center;
  padding: 8px;
  font-size: 12.5pt;
  font-weight: 700;
  margin-top: 4mm;
}
.body-grow {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  justify-content: center;
  margin: 6mm 0;
}
table.amt {
  width: 100%;
  border-collapse: collapse;
  font-size: 14pt;
  font-weight: 700;
}
table.amt td {
  border: 1px solid #000;
  padding: 11mm 4mm;
  vertical-align: middle;
}
table.amt td.num {
  width: 42%;
  text-align: center !important;
  font-variant-numeric: tabular-nums;
}
.words-box { margin-top: 8mm; font-size: 13pt; }
.foot {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-top: auto;
  padding-top: 10mm;
  font-weight: 700;
  direction: inherit;
}
.foot .place { text-align: start; }
.foot .stamp { min-width: 45mm; min-height: 28mm; }
`;

export function buildTresorCnas25SanadHtml(
  doc: TresorCnas25SanadDocument,
  locale: DocumentLocale = 'ar',
): string {
  const fr = locale === 'fr';
  const t = fr ? L.fr : L.ar;
  const place = fr ? doc.org.place_fr : doc.org.place_ar;
  const words = fr ? doc.amountInWords_fr : doc.amountInWords_ar;
  const subject = fr ? doc.subject_fr : doc.subject_ar;
  const period = fr ? doc.periodLabel_fr : doc.periodLabel_ar;

  const header = buildSanadFormHeaderHtml({
    title: t.title,
    titleSub: t.subtitle,
    org: doc.org,
    locale,
    year: doc.year,
    month: doc.month,
    printDate: doc.printDate,
    ordonnateurCode: doc.ordonnateurCode,
    employeesLabel: '',
    subject,
    paymentMode: paymentModeLabel('TRESOR', fr ? 'fr' : 'ar'),
    bankLabel: paymentModeLabel('TRESOR', fr ? 'fr' : 'ar'),
    accountNo: doc.accountNo,
    mandatNo: doc.mandatNo,
    mandatDate: doc.mandatDate,
    meta: doc.meta,
  });

  const placeLine = fr
    ? `${esc(place)}, ${t.placeOn} ${esc(doc.mandatDate)}`
    : `${esc(place)} ${t.placeOn} : ${esc(doc.mandatDate)}`;

  return `<!DOCTYPE html>
<html lang="${locale}" dir="${fr ? 'ltr' : 'rtl'}" class="${fr ? 'lang-fr' : ''}">
<head>
<meta charset="utf-8"/>
<title>${esc(t.title)}</title>
<style>${CSS}</style>
</head>
<body class="${fr ? 'lang-fr' : ''}">
<section class="page">
  ${header}
  <div class="banner">${esc(t.individualSubs)}</div>
  ${buildSanadAccountMetaTableHtml({
    accountLabel: t.accountNo,
    monthLabel: t.month,
    sheetLabel: t.sheetNo,
    accountNo: doc.accountNo,
    period,
    escFn: esc,
  })}
  <div class="body-grow">
    <table class="amt">
      <tr>
        <td>${esc(t.headcount)}</td>
        <td class="num">${doc.headcount}</td>
      </tr>
      <tr>
        <td>${esc(t.employerShare)}</td>
        <td class="num">${esc(fmtDa(doc.patronal))}</td>
      </tr>
      <tr>
        <td>${esc(t.total)}</td>
        <td class="num">${esc(fmtDa(doc.total))}</td>
      </tr>
    </table>
    <div class="words-box">
      ${amountWordsLineHtml(t.amountWords, words, fr ? 'fr' : 'ar', esc)}
    </div>
  </div>
  <footer class="foot">
    <div class="place">${placeLine}</div>
    <div class="stamp" aria-hidden="true"></div>
  </footer>
</section>
</body>
</html>`;
}
