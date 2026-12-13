/**
 * حوالة 14100 — one payment table (photo), then amount in words + 3 footer lines.
 * Not the T1 nafaqat dual-table layout.
 */
import type { TresorRecapDocument } from './tresorMandatRecap';
import type { DocumentLocale } from './decompteHtml';
import { AMOUNT_WORDS_CSS, amountWordsLineHtml } from './amountWordsLine';
import { pageGeometryCss } from '../print/pageGeometry';
import { DEFAULT_TRESOR_META } from '../config/tresorSettings';
import { paieListLabels } from './paieListFr3';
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
    formTitle: 'حوالة الدفع',
    scope: 'نفقات مقيدة في الميزانية العامة للدولة',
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
body { margin: 0; font-family: Arial, "Segoe UI", Tahoma, sans-serif; font-size: 10pt; color: #000; }
.page { direction: rtl; padding: 4mm; }
.lang-fr .page { direction: ltr; }
.top { text-align: center; margin-bottom: 3mm; }
.republic { font-weight: 700; font-size: calc(12pt + 4px); }
.republic-fr { font-weight: 700; font-size: calc(9.5pt + 4px); margin-top: 1px; letter-spacing: 0.02em; }
.form-id { font-weight: 700; font-size: 14pt; margin-top: 2px; }
.scope { font-size: 10pt; margin-top: 2px; }
.hdr {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 8mm;
  margin-bottom: 4mm;
}
.meta-kv { flex: 1; line-height: 1.55; }
.meta-kv .k { font-weight: 700; }
table.box2 {
  flex: 0 0 auto;
  width: 72mm;
  border-collapse: collapse;
  font-size: 8.5pt;
  margin: 0;
}
table.box2 td {
  border: 1px solid #000;
  padding: 1.2mm 1.5mm;
  vertical-align: middle;
}
table.box2 td.lab {
  font-weight: 700;
  width: 48%;
  white-space: nowrap;
}
table.lolf3 {
  border-collapse: collapse;
  min-width: 92mm;
  font-size: 8.5pt;
}
table.lolf3 th, table.lolf3 td {
  border: 1px solid #000;
  padding: 1.4mm 2mm;
  vertical-align: middle;
}
table.lolf3 th { font-weight: 700; text-align: center; }
table.lolf3 .c { text-align: center !important; font-variant-numeric: tabular-nums; }
table.pay {
  width: 100%;
  border-collapse: collapse;
  font-size: 10pt;
  margin-top: 2mm;
}
table.pay th, table.pay td {
  border: 1px solid #000;
  padding: 2.4mm 2.2mm;
  vertical-align: middle;
}
table.pay th { font-weight: 700; text-align: center; }
/* One payment line — give the row breathing room (same idea as R5 single-row). */
table.pay.single-row tbody tr:not(.tot) td {
  padding: 7mm 3mm;
  min-height: 14mm;
}
table.pay.single-row tbody tr.tot td {
  padding: 3.5mm 2.5mm;
}
td.c { text-align: center !important; }
td.num {
  text-align: center !important;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  font-weight: 700;
}
tr.tot td { font-weight: 700; }
.words { margin-top: 6mm; font-size: 11pt; }
.signs {
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: 8mm;
  margin-top: 12mm;
  font-weight: 700;
  text-align: center;
}
.signs .lab { margin-bottom: 14mm; }
.signs .line { border-top: 1px solid #000; margin: 0 8mm; }
`;

export function buildTresorCnas14100Html(
  doc: TresorRecapDocument,
  locale: DocumentLocale = 'ar',
): string {
  const fr = locale === 'fr';
  const t = fr ? L.fr : L.ar;
  const PL = paieListLabels(locale);
  const ministry = fr ? doc.org.ministry_fr : doc.org.ministry_ar;
  const direction = fr ? doc.org.direction_fr : doc.org.direction_ar;
  const office = fr ? doc.org.office_fr : doc.org.office_ar;
  const m = doc.meta;
  const subject = fr ? doc.subject_fr : doc.subject_ar;
  const corps = fr ? doc.workerKind_fr : doc.workerKind_ar;
  const words = fr ? doc.amountInWords_fr : doc.amountInWords_ar;
  const line = doc.budgetLines[0];
  const amount = line?.rightAmount ?? doc.net;
  const beneficiary = fr
    ? (line?.beneficiaryLabel_fr ?? '')
    : (line?.beneficiaryLabel_ar ?? '');
  const note = line?.note ?? '';

  const lolfTable = lolf3TableHtml(
    [
      [ministry, stripZ(m.program_portfolio ?? DEFAULT_TRESOR_META.program_portfolio), PL.portfolio],
      [direction, stripZ(m.program ?? DEFAULT_TRESOR_META.program), PL.program],
      [office, stripZ(m.sub_program ?? DEFAULT_TRESOR_META.sub_program), PL.subProgram],
      ['', stripZ(m.activity ?? DEFAULT_TRESOR_META.activity), PL.activity],
      ['', stripZ(m.sub_activity ?? DEFAULT_TRESOR_META.sub_activity), PL.subActivity],
    ],
    locale,
  );

  const treasurer = fr ? m.treasurer_fr : m.treasurer_ar;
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
        `<div><span class="k">${esc(k)} :</span> ${esc(v)}</div>`,
    )
    .join('\n');

  const comptRows = [
    [t.treasurer, treasurer],
    [t.rip, m.compte_tresor],
    [t.rit, m.rit],
    [t.nif, (m.nif ?? '').trim()],
  ]
    .map(
      ([lab, val]) =>
        `<tr><td class="lab">${esc(lab)}</td><td>${esc(val)}</td></tr>`,
    )
    .join('\n');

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
  <table class="pay single-row">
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
        <td class="c">${esc(line?.beneficiaryAccount ?? '')}</td>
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
  <div class="signs">
    <div>
      <div class="lab">${esc(t.ordonnateurSign)} :</div>
      <div class="line"></div>
    </div>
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
