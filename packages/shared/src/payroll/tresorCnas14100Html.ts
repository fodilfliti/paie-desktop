/**
 * حوالة 14100 — one payment table (photo), then amount in words + 3 footer lines.
 * Not the T1 nafaqat dual-table layout.
 */
import type { TresorRecapDocument } from './tresorMandatRecap';
import type { DocumentLocale } from './decompteHtml';
import { AMOUNT_WORDS_CSS, amountWordsLineHtml } from './amountWordsLine';
import { pageGeometryCss } from '../print/pageGeometry';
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
    formTitle: 'حوالة الدفع',
    scope: 'النفقات المقيدة على الميزانية العامة للدولة',
    ordonnateur: 'رمز الآمر بالصرف',
    fiscalYear: 'السنة المالية',
    mandatNo: 'رقم الحوالة',
    mandatDate: 'تاريخ الحوالة',
    corps: 'سلك مناصب الشغل',
    subject: 'موضوع الحوالة',
    cases: 'عدد حالات الدفع',
    treasurer: 'المحاسب العمومي المختص',
    rip: 'RIP / BIP',
    rit: 'RIT',
    nif: 'NIF',
    imputation: 'القيد الميزانياتي',
    beneficiary: 'تعيين الهيئة المستفيدة',
    account: 'حساب المستفيد',
    amount: 'المبلغ',
    notes: 'الملاحظات',
    total: 'المبلغ الإجمالي للحوالة',
    stopAt: 'تتوقف الحوالة بمبلغ قدره',
    ordonnateurSign: 'الآمر بالصرف',
    accountantSign: 'المحاسب العمومي المختص',
    payDate: 'تاريخ التسديد',
  },
  fr: {
    formTitle: 'Mandat de paiement',
    scope: 'Dépenses imputées au budget général de l’État',
    ordonnateur: 'Code ordonnateur',
    fiscalYear: 'Exercice',
    mandatNo: 'N° mandat',
    mandatDate: 'Date du mandat',
    corps: 'Corps / statut',
    subject: 'Objet du mandat',
    cases: 'Nombre de cas de paiement',
    treasurer: 'Comptable public compétent',
    rip: 'RIP / BIP',
    rit: 'RIT',
    nif: 'NIF',
    imputation: 'Imputation budgétaire',
    beneficiary: 'Organisme bénéficiaire',
    account: 'Compte bénéficiaire',
    amount: 'Montant',
    notes: 'Observations',
    total: 'Montant total du mandat',
    stopAt: 'Arrêté le mandat à',
    ordonnateurSign: 'Ordonnateur',
    accountantSign: 'Comptable public compétent',
    payDate: 'Date de paiement',
  },
} as const;

const CSS = `
${pageGeometryCss('a3-landscape')}
${AMOUNT_WORDS_CSS}
* { box-sizing: border-box; }
body { margin: 0; font-family: Arial, "Segoe UI", Tahoma, sans-serif; font-size: 13pt; color: #000; }
.page {
  direction: rtl;
  padding: 4mm;
  display: flex;
  flex-direction: column;
  min-height: 277mm;
}
.lang-fr .page { direction: ltr; }
.top { text-align: center; margin-bottom: 3mm; }
.body-grow {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  justify-content: center;
  margin-top: 12mm;
}
.republic { font-weight: 700; font-size: calc(14pt + 4px); }
.republic-fr { font-weight: 700; font-size: calc(11.5pt + 4px); margin-top: 1px; letter-spacing: 0.02em; }
.form-id { font-weight: 700; font-size: 18pt; margin-top: 2px; }
.scope { font-size: 13pt; margin-top: 2px; }
.hdr {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 8mm;
  margin-bottom: 2mm;
}
.meta-kv { flex: 1; font-size: 14pt; line-height: 1.55; }
.meta-kv .k { font-weight: 700; }
.meta-kv .v { font-weight: 600; }
table.box2 {
  flex: 0 0 auto;
  width: 100mm;
  border-collapse: collapse;
  font-size: 12.5pt;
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
  width: 120mm;
  font-size: 12.5pt;
}
table.lolf3 th, table.lolf3 td {
  border: 1px solid #000;
  padding: 1.6mm 2mm;
  vertical-align: middle;
}
table.lolf3 th { font-weight: 700; text-align: center; }
table.lolf3 .c { text-align: center !important; font-variant-numeric: tabular-nums; }
table.pay {
  width: 100%;
  border-collapse: collapse;
  font-size: 15pt;
  margin-top: 0;
}
table.pay th, table.pay td {
  border: 1px solid #000;
  padding: 2.4mm 2.2mm;
  vertical-align: middle;
}
table.pay th { font-weight: 700; text-align: center; padding: 5mm 3mm; font-size: 15pt; }
table.pay { table-layout: fixed; }
table.pay col.c-imp { width: 13%; }
table.pay col.c-ben { width: 22%; }
table.pay col.c-acc { width: 24%; }
table.pay col.c-amt { width: 17%; }
table.pay col.c-note { width: 24%; }
/* Account number on one line (never wrap digits). */
table.pay td.acc {
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  font-weight: 700;
  padding-inline: 2mm;
}
/* One payment line — more vertical room, pushed toward mid-page. */
table.pay.single-row tbody tr:not(.tot) td {
  padding: 14mm 4mm;
  min-height: 22mm;
  font-size: 15pt;
  font-weight: 600;
}
table.pay.single-row tbody tr:not(.tot) td.acc {
  font-size: 15pt;
  font-weight: 700;
}
table.pay.single-row tbody tr:not(.tot) td.num {
  font-size: 20pt;
  letter-spacing: 0.02em;
}
table.pay.single-row tbody tr.tot td {
  padding: 6mm 4mm;
  font-size: 16pt;
}
table.pay.single-row tbody tr.tot td.num {
  font-size: 22pt;
}
td.c { text-align: center !important; }
td.num {
  text-align: center !important;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  font-weight: 700;
}
tr.tot td { font-weight: 700; }
.words { margin-top: 8mm; font-size: 16pt; font-weight: 700; }
.signs {
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: 8mm;
  margin-top: auto;
  padding-top: 12mm;
  font-size: 15pt;
  font-weight: 700;
  text-align: center;
}
.signs .stamp { min-height: 28mm; }
.signs .lab { margin-bottom: 14mm; }
.signs .line { border-top: 1px solid #000; margin: 0 8mm; }
`;

export function buildTresorCnas14100Html(
  doc: TresorRecapDocument,
  locale: DocumentLocale = 'ar',
): string {
  const fr = locale === 'fr';
  const t = fr ? L.fr : L.ar;
  const m = doc.meta;
  const subject = fr ? doc.subject_fr : doc.subject_ar;
  const words = fr ? doc.amountInWords_fr : doc.amountInWords_ar;
  const corps = fr ? doc.workerKind_fr : doc.workerKind_ar;
  const line = doc.budgetLines[0];
  const amount = line?.rightAmount ?? doc.net;
  const beneficiary = fr
    ? (line?.beneficiaryLabel_fr ?? '')
    : (line?.beneficiaryLabel_ar ?? '');
  const note = line?.note ?? '';

  const lolfTable = lolf3TableHtml(buildLolfClassificationRows(m, locale), locale);

  const metaLines = [
    [t.ordonnateur, m.ordonnateur_code],
    [t.fiscalYear, String(doc.year)],
    [t.mandatNo, doc.mandatNo],
    [t.mandatDate, doc.mandatDate],
    [t.corps, corps],
    [t.subject, subject],
    [t.cases, '01'],
  ]
    .map(
      ([k, v]) =>
        `<div><span class="k">${esc(k)} :</span> <span class="v">${esc(v)}</span></div>`,
    )
    .join('\n');

  const comptRows = tresorIdentityBodyHtml(m, locale, esc);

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
    <table class="pay single-row">
      <colgroup>
        <col class="c-imp"/><col class="c-ben"/><col class="c-acc"/><col class="c-amt"/><col class="c-note"/>
      </colgroup>
      <thead>
        <tr>
          <th>${esc(t.imputation)}</th>
          <th>${esc(t.beneficiary)}</th>
          <th>${esc(t.account)}</th>
          <th>${esc(t.amount)}</th>
          <th>${esc(t.notes)}</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td class="c">${esc(line?.imputation ?? '')}</td>
          <td>${esc(beneficiary)}</td>
          <td class="c acc">${esc(line?.beneficiaryAccount ?? '')}</td>
          <td class="num">${esc(fmtDa(amount))}</td>
          <td>${esc(note)}</td>
        </tr>
        <tr class="tot">
          <td colspan="3">${esc(t.total)}</td>
          <td class="num">${esc(fmtDa(amount))}</td>
          <td></td>
        </tr>
      </tbody>
    </table>
    ${amountWordsLineHtml(t.stopAt, words, fr ? 'fr' : 'ar', esc)}
  </div>
  <div class="signs">
    <div class="stamp" aria-hidden="true"></div>
    <div>
      <div class="lab">${esc(t.accountantSign)} :</div>
      <div class="line"></div>
    </div>
    <div>
      <div class="lab">${esc(t.payDate)} :</div>
      <div class="line"></div>
    </div>
  </div>
</section>
</body>
</html>`;
}
