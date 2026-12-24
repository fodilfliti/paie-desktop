/**
 * Group 7 — بيان مساهمة الضمان 25% (photo): one table (hawala × account × amount),
 * then amount in words + 3 footer lines. Landscape, not the payroll Excel recap.
 */
import type { TresorCnas25Document } from './tresorCnas25Recap';
import type { DocumentLocale } from './decompteHtml';
import { AMOUNT_WORDS_CSS, amountWordsLineHtml } from './amountWordsLine';
import { pageGeometryCss } from '../print/pageGeometry';
import { DEFAULT_TRESOR_META } from '../config/tresorSettings';
import { payrollMonthNameAr, payrollMonthNameFr } from './payrollMonthNames';
import {
  buildLolfClassificationRows,
  lolf3TableHtml,
  tresorIdentityBodyHtml,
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

const L = {
  ar: {
    formTitle: 'بيان مساهمة في الضمان الاجتماعي والتقاعد 25%',
    scope: 'النفقات المقيدة على الميزانية العامة للدولة',
    ordonnateur: 'رمز الآمر بالصرف',
    fiscalYear: 'السنة المالية',
    mandatNo: 'رقم الحوالة',
    mandatDate: 'تاريخ الحوالة',
    corps: 'سلك مناصب الشغل',
    subject: 'موضوع النفقة',
    cases: 'عدد حالات الدفع',
    treasurer: 'المحاسب العمومي المختص',
    hawalaCol: 'رقم الحوالة',
    accountCol: 'حساب الدفع',
    amountCol: 'المبلغ',
    beneficiaryCol: 'المستفيد',
    beneficiaryVal: 'هيئة ضمان اجتماعي',
    subNotePrefix: 'اشتراك ضمان اجتماعي لشهر',
    total: 'المجموع',
    stopAt: 'أُوقف هذا البيان على مبلغ',
    ordonnateurSign: 'الآمر بالصرف',
    accountantSign: 'المحاسب العمومي المختص',
    ssBody: 'هيئة الضمان الاجتماعي',
    salaryOf: 'لأجر شهر',
    corpsMixed: 'مرسمين ومتعاقدين',
  },
  fr: {
    formTitle: 'État de cotisation sécurité sociale et retraite 25 %',
    scope: 'Dépenses imputées au budget général de l’État',
    ordonnateur: 'Code ordonnateur',
    fiscalYear: 'Exercice',
    mandatNo: 'N° mandat',
    mandatDate: 'Date du mandat',
    corps: 'Corps / statut',
    subject: 'Objet de la dépense',
    cases: 'Nombre de cas de paiement',
    treasurer: 'Comptable public compétent',
    hawalaCol: 'N° mandat',
    accountCol: 'Compte de paiement',
    amountCol: 'Montant',
    beneficiaryCol: 'Bénéficiaire',
    beneficiaryVal: 'Organisme de sécurité sociale',
    subNotePrefix: 'Cotisation sécurité sociale du mois',
    total: 'Total',
    stopAt: 'Arrêté le présent état à',
    ordonnateurSign: 'Ordonnateur',
    accountantSign: 'Comptable public compétent',
    ssBody: 'Organisme de sécurité sociale',
    salaryOf: 'Salaire du mois',
    corpsMixed: 'Titulaires et contractuels',
  },
} as const;

const CSS = `
${pageGeometryCss('a3-landscape')}
${AMOUNT_WORDS_CSS}
* { box-sizing: border-box; }
body { margin: 0; font-family: Arial, "Segoe UI", Tahoma, sans-serif; font-size: 11pt; color: #000; }
.page {
  direction: rtl;
  padding: 4mm;
  display: flex;
  flex-direction: column;
  min-height: 277mm;
}
.lang-fr .page { direction: ltr; }
.body-grow {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  justify-content: center;
  margin-top: 12mm;
}
.signs { margin-top: auto; padding-top: 12mm; }
/* Few lines (≈4–12): taller rows + larger amounts — there is room on A3. */
table.pay.roomy th { padding: 5mm 3mm; font-size: 16pt; }
table.pay.roomy tbody tr:not(.tot) td {
  padding: 8mm 4mm;
  font-size: 16pt;
  font-weight: 600;
}
table.pay.roomy tbody tr:not(.tot) td.num {
  font-size: 16pt;
  letter-spacing: 0.02em;
}
table.pay.roomy tbody tr.tot td { padding: 6mm 4mm; font-size: 16pt; }
table.pay.roomy tbody tr.tot td.num { font-size: 18pt; }
table.pay.sparse th { padding: 4mm 2.5mm; font-size: 15pt; }
table.pay.sparse tbody tr:not(.tot) td {
  padding: 12mm 4mm;
  font-size: 15pt;
  font-weight: 600;
}
table.pay.sparse tbody tr.tot td { padding: 5mm 3mm; font-size: 15pt; }
table.pay.sparse tbody tr:not(.tot) td.num { font-size: 16pt; }
table.pay.sparse tbody tr.tot td.num { font-size: 18pt; }
.top { text-align: center; margin-bottom: 3mm; }
.republic { font-weight: 700; font-size: calc(12pt + 4px); }
.republic-fr { font-weight: 700; font-size: calc(9.5pt + 4px); margin-top: 1px; letter-spacing: 0.02em; }
.form-id { font-weight: 700; font-size: 13pt; margin-top: 2px; }
.scope { font-size: 10pt; margin-top: 2px; }
.hdr {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 8mm;
  margin-bottom: 2mm;
}
.meta-kv { flex: 1; font-size: 11pt; line-height: 1.55; }
.meta-kv .k { font-weight: 700; }
.meta-kv .v { font-weight: 600; }
table.box2 {
  flex: 0 0 auto;
  width: 78mm;
  border-collapse: collapse;
  font-size: 10pt;
  margin: 0;
}
table.box2 td {
  border: 1px solid #000;
  padding: 1.6mm 2mm;
  vertical-align: middle;
}
table.box2 td:not(.lab) {
  font-weight: 600;
}
table.box2 td.lab {
  font-weight: 700;
  width: 48%;
  white-space: nowrap;
}
table.lolf3 {
  flex: 0 0 auto;
  border-collapse: collapse;
  width: 92mm;
  font-size: 10pt;
}
table.lolf3 th, table.lolf3 td {
  border: 1px solid #000;
  padding: 1.6mm 2mm;
  vertical-align: middle;
}
table.lolf3 th { font-weight: 700; text-align: center; }
table.lolf3 .c { text-align: center !important; font-variant-numeric: tabular-nums; }
.cnas-acc {
  text-align: center;
  font-family: Consolas, "Courier New", monospace;
  font-size: 16pt;
  font-weight: 700;
  letter-spacing: 0.06em;
  margin-bottom: 4mm;
}
table.pay {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
  font-size: 11pt;
  margin-top: 0;
}
table.pay col.c-hawala { width: 10%; }
table.pay col.c-acc { width: 19%; }
table.pay col.c-amt { width: 35%; }
table.pay col.c-ben { width: 22%; }
table.pay col.c-note { width: 14%; }
table.pay th, table.pay td {
  border: 1px solid #000;
  padding: 2.2mm 2.4mm;
  vertical-align: middle;
}
table.pay th { font-weight: 700; text-align: center; padding: 4mm 2.5mm; }
td.c { text-align: center !important; font-variant-numeric: tabular-nums; }
td.num {
  text-align: center !important;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  font-weight: 700;
}
tr.tot td { font-weight: 700; }
.words { margin-top: 8mm; font-size: 12pt; }
.signs {
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: 8mm;
  font-weight: 700;
  text-align: center;
}
.signs .stamp { min-height: 28mm; }
.signs .lab { margin-bottom: 14mm; }
.signs .line { border-top: 1px solid #000; margin: 0 8mm; }
`;

export function buildTresorCnas25BayanHtml(
  doc: TresorCnas25Document,
  locale: DocumentLocale = 'ar',
): string {
  const fr = locale === 'fr';
  const t = fr ? L.fr : L.ar;
  const m = doc.meta ?? DEFAULT_TRESOR_META;
  const subject =
    (fr ? doc.subject_fr : doc.subject_ar) ||
    `${t.salaryOf} ${fr ? payrollMonthNameFr(doc.month) : payrollMonthNameAr(doc.month)} ${doc.year}`;
  const words = fr ? doc.amountInWords_fr : doc.amountInWords_ar;

  const lolfTable = lolf3TableHtml(buildLolfClassificationRows(m, locale), locale);

  const metaLines = [
    [t.ordonnateur, doc.ordonnateurCode],
    [t.fiscalYear, String(doc.year)],
    [t.mandatNo, doc.parentHawalaNo],
    [t.mandatDate, doc.mandatDate],
    [t.corps, t.corpsMixed],
    [t.subject, subject],
    [t.cases, '01'],
  ]
    .map(([k, v]) => `<div><span class="k">${esc(k)} :</span> <span class="v">${esc(v)}</span></div>`)
    .join('\n');

  const comptRows = tresorIdentityBodyHtml(m, locale, esc);

  const monthLabel = `${fr ? payrollMonthNameFr(doc.month) : payrollMonthNameAr(doc.month)} ${doc.year}`;
  const subNote = `${t.subNotePrefix} ${monthLabel}`;

  const n = Math.max(1, doc.lines.length);
  const rows = doc.lines
    .map((r, i) => {
      const acc = fr ? r.label_fr : r.label_ar;
      return `<tr>
        <td class="c">${esc(r.hawalaNo)}</td>
        <td>${esc(acc)}</td>
        <td class="num">${esc(fmtDa(r.patronal))}</td>${
          i === 0
            ? `
        <td class="c" rowspan="${n}">${esc(t.beneficiaryVal)}</td>
        <td class="c" rowspan="${n}">${esc(subNote)}</td>`
            : ''
        }
      </tr>`;
    })
    .join('\n');
  const sparse = doc.lines.length <= 3;
  const roomy = !sparse && doc.lines.length <= 12;

  return `<!DOCTYPE html>
<html lang="${locale}" dir="${fr ? 'ltr' : 'rtl'}" class="${fr ? 'lang-fr' : ''}">
<head>
<meta charset="utf-8"/>
<title>${esc(t.formTitle)}</title>
<style>${CSS}</style>
</head>
<body class="${fr ? 'lang-fr' : ''}">
<section class="page">
  <header class="top">
    ${tresorRepublicHeaderHtml(doc.org)}
    <div class="form-id">${esc(t.formTitle)}</div>
    <div class="scope">${esc(t.scope)}</div>
  </header>
  <div class="hdr">
    <div class="meta-kv">${metaLines}</div>
    <table class="box2"><tbody>${comptRows}</tbody></table>
    ${lolfTable}
  </div>
  <div class="body-grow">
    <div class="cnas-acc">${esc(m.cnas_beneficiary_account || '4418100000')}</div>
    <table class="pay${sparse ? ' sparse' : ''}${roomy ? ' roomy' : ''}">
      <colgroup>
        <col class="c-hawala"/>
        <col class="c-acc"/>
        <col class="c-amt"/>
        <col class="c-ben"/>
        <col class="c-note"/>
      </colgroup>
      <thead>
        <tr>
          <th>${esc(t.hawalaCol)}</th>
          <th>${esc(t.accountCol)}</th>
          <th>${esc(t.amountCol)}</th>
          <th>${esc(t.beneficiaryCol)}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        ${rows}
        <tr class="tot">
          <td colspan="2">${esc(t.total)}</td>
          <td class="num">${esc(fmtDa(doc.totalPatronal))}</td>
          <td colspan="2"></td>
        </tr>
      </tbody>
    </table>
    <div class="words">
      ${amountWordsLineHtml(t.stopAt, words, fr ? 'fr' : 'ar', esc)}
    </div>
  </div>
  <div class="signs">
    <div class="stamp" aria-hidden="true"></div>
  </div>
</section>
</body>
</html>`;
}
