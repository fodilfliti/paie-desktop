/**
 * R2 HTML — حوالة الدفع T1:
 * titles → (meta text | RIP/BIP+NIF table | التسمية LOLF) like R1 →
 * net → (مستفيدين 60% | القيد الميزانياتي) → frame.
 * No table colors.
 */
import type { TresorRecapDocument } from './tresorMandatRecap';
import type { DocumentLocale } from './decompteHtml';
import { AMOUNT_WORDS_CSS, amountWordsLineHtml } from './amountWordsLine';
import { pageGeometryCss } from '../print/pageGeometry';
import { TRESOR_LARGE_PRINT_CSS, TRESOR_LARGE_PRINT_DESIGN } from './tresorLargePrint';
import {
  buildLolfClassificationRows,
  lolf3TableHtml,
  tresorIdentityBodyHtml,
  tresorRepublicHeaderHtml,
} from './tresorFormHeaderHtml';

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtDa(n: number): string {
  if (!Number.isFinite(n)) return '';
  if (n === 0) return '0,00';
  return n.toLocaleString('fr-DZ', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function labels(locale: DocumentLocale) {
  if (locale === 'fr') {
    return {
      formTitle: 'Mandat de paiement T1 :',
      scope: 'Dépenses imputées au budget général de l’État',
      treasurer: 'Comptable public compétent',
      rip: 'RIP / BIP',
      rit: 'RIT',
      nif: 'NIF',
      name: 'Libellé',
      code: 'Code',
      activityClass: 'Classification par activité',
      ordonnateur: 'Code ordonnateur',
      portfolio: 'Portefeuille',
      program: 'Programme',
      activity: 'Activité',
      subActivity: 'Sous-activité',
      subProgram: 'Sous-programme',
      fiscalYear: 'Exercice',
      mandatNo: 'N° mandat',
      mandatDate: 'Date mandat',
      corps: 'Corps / statut',
      subject: 'Objet de la dépense',
      paymentMode: 'Mode de paiement',
      cases: 'Nombre de cas de paiement',
      netBlock: 'Montant net à payer (brut − retenues)',
      netTotal: 'Montant net total à payer',
      notes: 'Observations',
      amount: 'Montant',
      account: 'Compte bénéficiaire',
      beneficiary: 'Bénéficiaires / organismes',
      imputation: 'Imputation budgétaire',
      totalRet: 'Total des retenues',
      gross: 'Montant brut',
      totalGeneral: 'Total général',
      accountantFrame: 'Cadre réservé au comptable public',
      totalPay: 'Montant total à payer',
      reject: 'Rejet',
      payable: 'Dépense payable',
      accountantDed: 'Retenues du comptable public',
      netPay: 'Montant net total à payer',
      stopAt: 'Arrêté le mandat à',
      ordonnateurSign: 'Ordonnateur',
    };
  }
  return {
    formTitle: 'حوالة الدفع T1 :',
    scope: 'النفقات المقيدة على الميزانية العامة للدولة',
    treasurer: 'المحاسب العمومي المختص',
    rip: 'RIP / BIP',
    rit: 'RIT',
    nif: 'NIF',
    name: 'التسمية',
    code: 'الرمز',
    activityClass: 'التصنيف حسب النشاط',
    ordonnateur: 'رمز الآمر بالصرف',
    portfolio: 'محفظة البرامج',
    program: 'البرنامج',
    activity: 'النشاط',
    subActivity: 'النشاط الفرعي',
    subProgram: 'البرنامج الفرعي',
    fiscalYear: 'السنة المالية',
    mandatNo: 'رقم الحوالة',
    mandatDate: 'تاريخ الحوالة',
    corps: 'سلك مناصب الشغل',
    subject: 'موضوع النفقة',
    paymentMode: 'طريقة الدفع',
    cases: 'عدد حالات الدفع',
    netBlock: 'مبلغ الإجمالي للدفع (الإجمالي الخام- مجموع الإقتطاعات)',
    netTotal: 'مبلغ صافي الإجمالي للدفع',
    notes: 'ملاحظات',
    amount: 'المبلغ',
    account: 'حساب المستفيد',
    beneficiary: 'تحديد المستفيدين أو المؤسسات',
    imputation: 'القيد الميزانياتي',
    totalRet: 'مجموع الإقتطاعات',
    gross: 'الإجمالي الخام',
    totalGeneral: 'الإجمالي العام',
    accountantFrame: 'الاطار المخصص للمحاسب العمومي',
    totalPay: 'المبلغ الاجمالي للدفع',
    reject: 'الرفض',
    payable: 'نفقة قابلة للدفع',
    accountantDed: 'اقتطاعات المحاسب العمومي',
    netPay: 'المبلغ الاجمالي الصافي للدفع',
    stopAt: 'توقف الحوالة على مبلغ',
    ordonnateurSign: 'الآمر بالصرف',
  };
}

function docPageHtml(
  doc: TresorRecapDocument,
  locale: DocumentLocale,
  pageBreak: boolean,
): string {
  const fr = locale === 'fr';
  const L = labels(locale);
  const m = doc.meta;
  const subject = fr ? doc.subject_fr : doc.subject_ar;
  const words = fr ? doc.amountInWords_fr : doc.amountInWords_ar;
  const workerKind = fr ? doc.workerKind_fr : doc.workerKind_ar;
  const comptRows = tresorIdentityBodyHtml(m, locale, esc);

  const metaLines = [
    [L.ordonnateur, m.ordonnateur_code],
    [L.fiscalYear, String(doc.year)],
    [L.mandatNo, doc.mandatNo],
    [L.mandatDate, doc.mandatDate],
    [L.corps, workerKind],
    [L.subject, subject],
    [L.paymentMode, doc.paymentMode],
    [L.cases, String(doc.beneficiaryCount)],
  ]
    .map(
      ([lab, val]) =>
        `<div class="kv"><span class="k">${esc(lab)} :</span> <span class="v">${esc(val)}</span></div>`,
    )
    .join('\n');

  const lolfTable = lolf3TableHtml(buildLolfClassificationRows(m, locale), locale);

  const netRows = doc.netChannelLines
    .map(
      (line) =>
        `<tr><td>${esc(line.label)}</td><td class="num num-imp">${esc(fmtDa(line.amount))}</td></tr>`,
    )
    .join('');

  const articleRows = doc.budgetLines
    .filter((line) => line.imputation.trim() !== '')
    .map(
      (line) =>
        `<tr><td class="art">${esc(line.imputation)}</td><td class="num num-key">${esc(fmtDa(line.rightAmount))}</td></tr>`,
    )
    .join('');

  // Merge consecutive ded rows that share the same beneficiary label (e.g. سند التحصيد: 4317000000 + 7281600000).
  const dedRows = doc.budgetLines
    .map((line, i) => {
      const ben = fr ? line.beneficiaryLabel_fr : line.beneficiaryLabel_ar;
      const prev = i > 0 ? doc.budgetLines[i - 1]! : null;
      const prevBen = prev ? (fr ? prev.beneficiaryLabel_fr : prev.beneficiaryLabel_ar) : null;
      const sameAsPrev = prevBen === ben;
      let span = 1;
      if (!sameAsPrev) {
        for (let j = i + 1; j < doc.budgetLines.length; j += 1) {
          const next = doc.budgetLines[j]!;
          const nextBen = fr ? next.beneficiaryLabel_fr : next.beneficiaryLabel_ar;
          if (nextBen === ben) span += 1;
          else break;
        }
      }
      const labelCell = sameAsPrev
        ? ''
        : `<td class="ben"${span > 1 ? ` rowspan="${span}"` : ''}>${esc(ben)}</td>`;
      return `<tr>
      ${labelCell}
      <td class="acc">${esc(line.beneficiaryAccount)}</td>
      <td class="num num-key">${esc(fmtDa(line.leftAmount))}</td>
      <td class="note">${esc(line.note)}</td>
    </tr>`;
    })
    .join('');

  return `<section class="page${pageBreak ? ' break' : ''}">
  <header class="top">
    ${tresorRepublicHeaderHtml(doc.org)}
    <div class="form-id">${esc(L.formTitle)}</div>
    <div class="scope">${esc(L.scope)}</div>
  </header>

  <div class="hdr-row">
    <div class="meta-kv">
      ${metaLines}
    </div>
    <table class="box2">
      <tbody>${comptRows}</tbody>
    </table>
    ${lolfTable}
  </div>

  <div class="mid-row">
    <div class="net-block">
      <table class="net-tbl">
        <thead>
          <tr>
            <th>${esc(doc.paymentMode)}</th>
            <th class="net-h">${esc(L.netBlock)}</th>
          </tr>
        </thead>
        <tbody>
          ${netRows}
          <tr class="tot">
            <td>${esc(L.netTotal)}</td>
            <td class="num num-imp">${esc(fmtDa(doc.net))}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>

  <div class="ded-row">
    <table class="art-tbl">
      <thead>
        <tr>
          <th>${esc(L.imputation)}</th>
          <th>${esc(L.amount)}</th>
        </tr>
      </thead>
      <tbody>
        ${articleRows}
        <tr class="tot">
          <td>${esc(L.totalGeneral)}</td>
          <td class="num num-imp">${esc(fmtDa(doc.gross))}</td>
        </tr>
      </tbody>
    </table>
    <table class="ded">
      <thead>
        <tr>
          <th>${esc(L.beneficiary)}</th>
          <th>${esc(L.account)}</th>
          <th>${esc(L.amount)}</th>
          <th class="note-h"></th>
        </tr>
      </thead>
      <tbody>
        ${dedRows}
        <tr class="tot">
          <td colspan="2"></td>
          <td class="num num-imp">${esc(fmtDa(doc.totalRetenues))}</td>
          <td class="note"></td>
        </tr>
      </tbody>
    </table>
  </div>

  <div class="frame-row">
    <div class="frame-amount">
      ${amountWordsLineHtml(L.stopAt, words, fr ? 'fr' : 'ar', esc)}
    </div>
    <div class="frame">
      <table class="frame-tbl">
        <thead>
          <tr>
            <th colspan="2">${esc(L.accountantFrame)}</th>
          </tr>
        </thead>
        <tbody>
          <tr><td class="lab">${esc(L.totalPay)}</td><td class="val"></td></tr>
          <tr><td class="lab">${esc(L.reject)}</td><td class="val"></td></tr>
          <tr><td class="lab">${esc(L.payable)}</td><td class="val"></td></tr>
          <tr><td class="lab">${esc(L.accountantDed)}</td><td class="val"></td></tr>
          <tr><td class="lab">${esc(L.netPay)}</td><td class="val"></td></tr>
        </tbody>
      </table>
      <div class="sign-row">
        <div class="stamp" aria-hidden="true"></div>
        <div class="sign-acc">${esc(L.treasurer)} : _______________</div>
      </div>
    </div>
  </div>
</section>`;
}

const CSS = `
${pageGeometryCss('a3-landscape', TRESOR_LARGE_PRINT_DESIGN)}
* { box-sizing: border-box; }
body { margin: 0; font-family: Arial, "Segoe UI", Tahoma, sans-serif; font-size: 9pt; color: #000; background: #fff; }
.page { direction: rtl; padding: 3mm 4mm; }
.page.break { page-break-after: always; break-after: page; }
.lang-fr .page { direction: ltr; }
.top { text-align: center; margin-bottom: 1.5mm; }
.republic { font-weight: 700; font-size: calc(12pt + 4px); }
.republic-fr { font-weight: 700; font-size: calc(9.5pt + 4px); margin-top: 1px; letter-spacing: 0.02em; }
.form-id { font-weight: 700; font-size: 13pt; margin-top: 1px; }
.scope { font-size: 10pt; margin-top: 1px; }
.hdr-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
  margin-bottom: 2mm;
}
.hdr-row .meta-kv {
  flex: 1 1 0;
  min-width: 0;
}
.hdr-row table.box2 {
  flex: 0 0 auto;
  width: 78mm;
  margin-bottom: 0;
}
.hdr-row table.lolf3 {
  flex: 0 0 auto;
  width: 92mm;
  margin-bottom: 0;
}
.mid-row {
  margin-bottom: 2mm;
}
.mid-row .net-block { max-width: 50%; }
.ded-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
  margin-bottom: 2mm;
}
.meta-kv {
  font-size: 9pt;
  line-height: 1.5;
  padding: 1px 2px;
  min-width: 0;
}
.meta-kv .kv { margin: 0 0 2px; }
.meta-kv .k { font-weight: 700; }
.meta-kv .v { font-weight: 600; }
table.ded {
  width: 60%;
  flex: 0 0 60%;
  max-width: 60%;
  border-collapse: collapse;
  margin-bottom: 0;
}
table.art-tbl {
  width: auto;
  flex: 1 1 0;
  min-width: 0;
  border-collapse: collapse;
  margin-bottom: 0;
}
table.box2, table.lolf3, table.net-tbl {
  width: 100%;
  border-collapse: collapse;
  margin-bottom: 2mm;
}
table.box2 td, table.lolf3 td,
table.net-tbl td, table.art-tbl td,
table.ded td,
table.lolf3 th, table.net-tbl th, table.art-tbl th, table.ded th {
  border: 1px solid #000;
  padding: 1.2mm 1.8mm;
  vertical-align: middle;
  color: #000;
}
table.box2 td, table.lolf3 td, table.net-tbl td, table.art-tbl td, table.ded td {
  background: transparent;
}
table.box2 td.lab { font-weight: 700; width: 42%; white-space: nowrap; }
table.lolf3 th, table.art-tbl th, table.ded th, table.net-tbl th {
  font-weight: 700;
  text-align: center;
  font-size: 8.5pt;
  background: #cfcfcf;
  padding: 1.4mm 1.8mm;
}
table.lolf3 .c, .num {
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.num-imp { font-weight: 700; }
.num-key { font-weight: 600; }
table.net-tbl th.net-h {
  font-size: 8pt;
  line-height: 1.35;
  max-width: 55mm;
}
.art-tbl .art { font-family: Consolas, monospace; font-weight: 700; }
.ded .acc { width: 24%; font-size: 8.5pt; white-space: nowrap; text-align: center; font-variant-numeric: tabular-nums; }
.ded th.note-h,
.ded td.note {
  width: 14%;
  text-align: center;
  vertical-align: middle;
  background: #fff;
}
/* One continuous note column: no internal borders */
.ded th.note-h {
  border-bottom: none;
  padding: 0;
}
.ded td.note {
  border-top: none;
  border-bottom: none;
  font-size: 8.5pt;
}
.ded tbody tr:last-child td.note {
  border-bottom: 1px solid #000;
}
tr.tot { font-weight: 700; }
.frame-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
  margin-top: 2mm;
}
.frame-amount {
  flex: 1 1 0;
  min-width: 0;
  font-size: 9pt;
}
.frame {
  flex: 0 0 35%;
  max-width: 35%;
}
table.frame-tbl {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
}
table.frame-tbl th,
table.frame-tbl td {
  border: 1px solid #000;
  padding: 1.1mm 1.8mm;
  vertical-align: middle;
  color: #000;
}
table.frame-tbl thead th {
  background: #cfcfcf;
  font-weight: 700;
  font-size: 9pt;
  text-align: center;
  line-height: 1.25;
  padding: 1.3mm 1.8mm;
}
table.frame-tbl tbody td.lab {
  width: 62%;
  font-weight: 700;
  font-size: 8.5pt;
  background: #fff;
  white-space: nowrap;
}
table.frame-tbl tbody td.val {
  background: #fff;
  min-height: 6mm;
  height: 6mm;
}
.sign-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  margin-top: 2.5mm;
  align-items: start;
  font-weight: 700;
  font-size: 9pt;
}
.sign-row .stamp { min-height: 10mm; }
.sign-ord { text-align: start; }
.sign-acc { text-align: end; }
${AMOUNT_WORDS_CSS}
${TRESOR_LARGE_PRINT_CSS}
/* T1 body tables: compact padding + readable figures so bank lists & frame fit on 1 page. */
table.net-tbl, table.art-tbl, table.ded, table.frame-tbl { font-size: calc(9pt + 6px); }
table.net-tbl th, table.art-tbl th, table.ded th { font-size: calc(8.5pt + 6px); }
table.net-tbl th.net-h { font-size: calc(8pt + 7px); max-width: 80mm; }
table.net-tbl td, table.art-tbl td, table.ded td { padding: 1.1mm 1.8mm; font-weight: 600; }
.ded .acc { font-size: calc(8.5pt + 8px); font-weight: 700; }
table.ded th:nth-child(2) { font-size: calc(8.5pt + 7px); }
table.ded tbody td.ben { font-size: calc(9pt + 7px); font-weight: 700; }
.ded td.note { font-size: calc(8.5pt + 6px); }
.art-tbl .art { font-weight: 700; }
.num { font-size: calc(9pt + 6px); }
.num-key { font-size: calc(9pt + 7px); font-weight: 700; }
.num-imp { font-size: calc(9pt + 8px); font-weight: 700; }
table.net-tbl tr.tot td,
table.art-tbl tr.tot td,
table.ded tr.tot td {
  padding: 1.5mm 1.8mm;
  font-size: calc(9pt + 7px);
  font-weight: 700;
  border-top: 2px solid #000;
}
table.net-tbl tr.tot td.num-imp,
table.art-tbl tr.tot td.num-imp,
table.ded tr.tot td.num-imp { font-size: calc(9pt + 9px); }
table.frame-tbl thead th { font-size: calc(9pt + 6px); }
table.frame-tbl tbody td.lab { font-size: calc(8.5pt + 6px); }
table.frame-tbl tbody td.val { height: 6mm; min-height: 6mm; }
.frame-amount, .sign-row { font-size: calc(11pt + 2px); }
/* Identity boxes (RIT/NIF, comptable) + LOLF table + meta lines: +2px on labels and values. */
.meta-kv { font-size: calc(9pt + 2px); }
table.box2 td, table.lolf3 td { font-size: calc(9pt + 2px); }
table.lolf3 th { font-size: calc(8.5pt + 2px); }`;

export function buildTresorMandatRecapHtml(
  doc: TresorRecapDocument | TresorRecapDocument[],
  locale: DocumentLocale = 'ar',
): string {
  const list = Array.isArray(doc) ? doc : [doc];
  const pages = list
    .map((d, i) => docPageHtml(d, locale, i < list.length - 1))
    .join('\n');
  const title = locale === 'fr' ? 'Mandat de paiement T1' : 'حوالة الدفع T1';
  return `<!DOCTYPE html>
<html lang="${locale}" class="${locale === 'fr' ? 'lang-fr' : 'lang-ar'}">
<head>
<meta charset="utf-8"/>
<title>${esc(title)}</title>
<style>${CSS}</style>
</head>
<body>
${pages}
</body>
</html>`;
}
