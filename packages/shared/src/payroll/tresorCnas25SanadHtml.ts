/**
 * سند الإيرادات 25% — same form family as the 9% slice sanad (A4 portrait).
 * One table: headcount + employer 25% + total. Then amount in words + 3 footer lines.
 */
import type { TresorCnas25SanadDocument } from './tresorCnas25Sanad';
import type { DocumentLocale } from './decompteHtml';
import { AMOUNT_WORDS_CSS, amountWordsLineHtml } from './amountWordsLine';
import { pageGeometryCss } from '../print/pageGeometry';
import { DEFAULT_TRESOR_META } from '../config/tresorSettings';
import { paieListLabels } from './paieListFr3';
import { CNAS_SS_EMPLOYER_RATE } from './cnasFr3';
import {
  lolf3TableHtml,
  tresorRepublicHeaderHtml,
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

function stripZ(code: string | undefined): string {
  const s = (code ?? '').trim();
  if (!s) return '';
  const t = s.replace(/^0+/, '');
  return t || '0';
}

const L = {
  ar: {
    title: 'سند الإيرادات',
    subtitle: 'دفع مساهمة لهيئة الضمان الاجتماعي',
    branch: 'الفرع',
    employeesSection: 'قسم المستخدمين',
    chapter: 'الباب',
    model: 'النموذج',
    individualSubs: 'الإشتراكات الفردية',
    accountNo: 'رقم الحساب',
    month: 'الشهر',
    sheetNo: 'رقم الورقة',
    deductionLine: 'الإقتطاع المبين في الحوالة رقم',
    amountEstimate: 'و مبلغه يقدر بـ',
    headcount: 'عدد الموظفين',
    employerShare: `قسيمة صاحب العمل بنسبة ${Math.round(CNAS_SS_EMPLOYER_RATE * 100)} %`,
    total: 'المجموع',
    amountWords: 'تحدد هذه الحالة بـ',
    fixedAt: 'يحدد هذا السند في المبلغ المقدر بـ',
    placeOn: 'في',
    ordonnateurSign: 'الأمر بالصرف',
    da: 'دج',
    fiscalYear: 'سنة التسيير',
    mandatDateLabel: 'تاريخ الحوالة',
    mandatNoLabel: 'رقم الحوالة',
  },
  fr: {
    title: 'Titre de recettes',
    subtitle: 'Paiement cotisation organisme de sécurité sociale',
    branch: 'Article',
    employeesSection: 'Personnel',
    chapter: 'Chapitre',
    model: 'Modèle',
    individualSubs: 'Cotisations individuelles',
    accountNo: 'N° de compte',
    month: 'Mois',
    sheetNo: 'N° feuille',
    deductionLine: 'Retenue portée sur le mandat n°',
    amountEstimate: 'd’un montant de',
    headcount: 'Nombre d’agents',
    employerShare: `Part patronale à ${Math.round(CNAS_SS_EMPLOYER_RATE * 100)} %`,
    total: 'Total',
    amountWords: 'Arrêté à',
    fixedAt: 'Le présent titre est arrêté à',
    placeOn: 'le',
    ordonnateurSign: 'Ordonnateur',
    da: 'DA',
    fiscalYear: 'Exercice',
    mandatDateLabel: 'Date du mandat',
    mandatNoLabel: 'N° mandat',
  },
} as const;

const CSS = `
${pageGeometryCss('a4-portrait')}
${AMOUNT_WORDS_CSS}
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: Arial, "Segoe UI", Tahoma, sans-serif;
  font-size: 10.5pt;
  color: #000;
  background: #fff;
}
.page { direction: rtl; padding: 8mm; }
.lang-fr .page { direction: ltr; }
/* Republic always alone on top — never in the same flex row as LOLF. */
.top {
  text-align: center;
  margin-bottom: 5mm;
  line-height: 1.35;
}
.top .republic {
  text-decoration: underline;
  font-size: calc(12pt + 2px);
  font-weight: 700;
}
.top .republic-fr {
  font-size: calc(9pt + 2px);
  font-weight: 700;
  letter-spacing: 0.02em;
  margin-top: 1px;
}
.hdr {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 6mm;
  margin-bottom: 5mm;
}
.org {
  font-weight: 700;
  line-height: 1.55;
  text-align: start;
  font-size: 10pt;
}
table.lolf3 {
  border-collapse: collapse;
  width: 72mm;
  min-width: 72mm;
  max-width: 78mm;
  font-size: 7.5pt;
  flex: 0 0 auto;
}
table.lolf3 th, table.lolf3 td {
  border: 1px solid #000;
  padding: 1mm 1.4mm;
  vertical-align: middle;
  line-height: 1.25;
}
table.lolf3 th { font-weight: 700; text-align: center; }
table.lolf3 .c { text-align: center !important; font-variant-numeric: tabular-nums; }
.title {
  text-align: center;
  font-size: 18pt;
  font-weight: 700;
  text-decoration: underline;
  margin: 5mm 0 2.5mm;
}
.sub { text-align: center; font-weight: 700; margin-bottom: 5mm; font-size: 11pt; }
.meta-row {
  display: grid;
  grid-template-columns: 0.8fr 1.6fr 1.4fr 0.8fr;
  gap: 0;
}
.meta-row .box {
  border: 1px solid #000;
  border-left: none;
  padding: 5px 4px;
  text-align: center;
  font-weight: 700;
  font-size: 10pt;
  min-height: 26px;
}
.meta-row .box:first-child { border-left: 1px solid #000; }
.lang-fr .meta-row .box { border-left: 1px solid #000; border-right: none; }
.lang-fr .meta-row .box:last-child { border-right: 1px solid #000; }
.meta-row.vals .box { font-weight: 400; border-top: none; }
.banner {
  border: 1px solid #000;
  border-top: none;
  text-align: center;
  padding: 8px;
  font-size: 13pt;
  font-weight: 700;
}
.meta-row.acc {
  grid-template-columns: 2.2fr 1.6fr 0.8fr;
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
.ded-line .gap { flex: 1; min-width: 28px; border-bottom: 1px dotted #000; }
table.amt {
  width: 100%;
  border-collapse: collapse;
  font-size: 13pt;
  font-weight: 700;
}
table.amt td {
  border: 1px solid #000;
  padding: 6mm 4mm;
  vertical-align: middle;
}
table.amt td.num {
  width: 42%;
  text-align: center !important;
  font-variant-numeric: tabular-nums;
}
.words-box { margin-top: 6mm; font-size: 12pt; }
.fixed { margin-top: 8mm; font-weight: 700; }
.foot {
  display: flex;
  justify-content: space-between;
  margin-top: 14mm;
  font-weight: 700;
}
`;

export function buildTresorCnas25SanadHtml(
  doc: TresorCnas25SanadDocument,
  locale: DocumentLocale = 'ar',
): string {
  const fr = locale === 'fr';
  const t = fr ? L.fr : L.ar;
  const PL = paieListLabels(locale);
  const ministry = fr ? doc.org.ministry_fr : doc.org.ministry_ar;
  const direction = fr ? doc.org.direction_fr : doc.org.direction_ar;
  const office = fr ? doc.org.office_fr : doc.org.office_ar;
  const place = fr ? doc.org.place_fr : doc.org.place_ar;
  const period = fr ? doc.periodLabel_fr : doc.periodLabel_ar;
  const words = fr ? doc.amountInWords_fr : doc.amountInWords_ar;
  const m = doc.meta;

  const lolfTable = lolf3TableHtml(
    [
      [ministry, stripZ(m.program_portfolio ?? DEFAULT_TRESOR_META.program_portfolio), PL.portfolio],
      [direction, stripZ(m.program ?? DEFAULT_TRESOR_META.program), PL.program],
      [office, stripZ(m.activity ?? DEFAULT_TRESOR_META.activity), PL.activity],
    ],
    locale,
  );

  const placeLine = fr
    ? `${place} ${t.placeOn} ${esc(doc.mandatDate)}`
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
  <header class="top">
    ${tresorRepublicHeaderHtml(doc.org)}
  </header>
  <div class="hdr">
    <div class="org">
      <div>${esc(place)}</div>
      <div>${esc(office)}</div>
      <div>${esc(t.fiscalYear)} : ${esc(String(doc.year))}</div>
      <div>${esc(t.mandatDateLabel)} : ${esc(doc.mandatDate)}</div>
      <div>${esc(t.mandatNoLabel)} : ${esc(doc.mandatNo)}</div>
    </div>
    ${lolfTable}
  </div>
  <h1 class="title">${esc(t.title)}</h1>
  <div class="sub">${esc(t.subtitle)}</div>
  <div class="meta-row">
    <div class="box">${esc(t.branch)}</div>
    <div class="box">${esc(t.employeesSection)}</div>
    <div class="box">${esc(t.chapter)}</div>
    <div class="box">${esc(t.model)}</div>
  </div>
  <div class="meta-row vals">
    <div class="box"></div>
    <div class="box">${esc(String(doc.year))}</div>
    <div class="box">${esc(doc.chapitre)}</div>
    <div class="box"></div>
  </div>
  <div class="banner">${esc(t.individualSubs)}</div>
  <div class="meta-row acc">
    <div class="box">${esc(t.accountNo)}</div>
    <div class="box">${esc(t.month)}</div>
    <div class="box">${esc(t.sheetNo)}</div>
  </div>
  <div class="meta-row vals acc">
    <div class="box">${esc(doc.accountNo)}</div>
    <div class="box">${esc(period)}</div>
    <div class="box"></div>
  </div>
  <div class="ded-line">
    <span>${esc(t.deductionLine)}</span>
    <strong>${esc(doc.mandatNo)}</strong>
    <span class="gap"></span>
    <span>${esc(t.amountEstimate)}</span>
    <strong>${esc(fmtDa(doc.total))} ${esc(t.da)}</strong>
  </div>
  <table class="amt">
    <tr>
      <td>${esc(t.headcount)}</td>
      <td class="num">${esc(String(doc.headcount))}</td>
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
  <div class="fixed">${esc(t.fixedAt)} : ${esc(fmtDa(doc.total))} ${esc(t.da)}</div>
  <footer class="foot">
    <div>${placeLine}</div>
    <div>${esc(t.ordonnateurSign)}</div>
  </footer>
</section>
</body>
</html>`;
}
