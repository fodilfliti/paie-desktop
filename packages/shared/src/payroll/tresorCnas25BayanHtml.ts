/**
 * Group 7 — بيان مساهمة الضمان 25% (photo): one table (hawala × account × amount),
 * then amount in words + 3 footer lines. Landscape, not the payroll Excel recap.
 */
import type { TresorCnas25Document } from './tresorCnas25Recap';
import { tresorCnas25Labels } from './tresorCnas25Recap';
import type { DocumentLocale } from './decompteHtml';
import { AMOUNT_WORDS_CSS, amountWordsLineHtml } from './amountWordsLine';
import { pageGeometryCss } from '../print/pageGeometry';
import { DEFAULT_TRESOR_META } from '../config/tresorSettings';
import { paieListLabels } from './paieListFr3';
import { payrollMonthNameAr, payrollMonthNameFr } from './payrollMonthNames';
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
    formTitle: 'بيان مساهمة في الضمان الاجتماعي والتقاعد 25%',
    scope: 'نفقات مقيدة في الميزانية العامة للدولة',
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
body { margin: 0; font-family: Arial, "Segoe UI", Tahoma, sans-serif; font-size: 10pt; color: #000; }
.page { direction: rtl; padding: 4mm; }
.lang-fr .page { direction: ltr; }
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
  margin-bottom: 4mm;
}
.meta-kv { flex: 1; line-height: 1.55; }
.meta-kv .k { font-weight: 700; }
.treas {
  border: 1px solid #000;
  padding: 2mm 3mm;
  min-width: 62mm;
  font-size: 9pt;
}
.treas .k { font-weight: 700; }
table.lolf3 {
  border-collapse: collapse;
  min-width: 88mm;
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
  font-size: 11pt;
  margin-top: 2mm;
}
table.pay th, table.pay td {
  border: 1px solid #000;
  padding: 2.2mm 2.4mm;
  vertical-align: middle;
}
table.pay th { font-weight: 700; text-align: center; }
td.c { text-align: center !important; font-variant-numeric: tabular-nums; }
td.num {
  text-align: center !important;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  font-weight: 700;
}
tr.tot td { font-weight: 700; }
.words { margin-top: 6mm; font-size: 11pt; }
.ss-box {
  margin-top: 6mm;
  border: 1px solid #000;
  padding: 3mm 4mm;
  font-weight: 700;
  display: inline-block;
}
.signs {
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: 8mm;
  margin-top: 10mm;
  font-weight: 700;
  text-align: center;
}
.signs .lab { margin-bottom: 14mm; }
.signs .line { border-top: 1px solid #000; margin: 0 8mm; }
`;

export function buildTresorCnas25BayanHtml(
  doc: TresorCnas25Document,
  locale: DocumentLocale = 'ar',
): string {
  const fr = locale === 'fr';
  const t = fr ? L.fr : L.ar;
  const recap = tresorCnas25Labels(locale);
  const PL = paieListLabels(locale);
  const ministry = fr ? doc.org.ministry_fr : doc.org.ministry_ar;
  const direction = fr ? doc.org.direction_fr : doc.org.direction_ar;
  const office = fr ? doc.org.office_fr : doc.org.office_ar;
  const m = doc.meta ?? DEFAULT_TRESOR_META;
  const treasurer = fr ? m.treasurer_fr : m.treasurer_ar;
  const subject =
    (fr ? doc.subject_fr : doc.subject_ar) ||
    `${t.salaryOf} ${fr ? payrollMonthNameFr(doc.month) : payrollMonthNameAr(doc.month)} ${doc.year}`;
  const words = fr ? doc.amountInWords_fr : doc.amountInWords_ar;
  const monthName = fr ? payrollMonthNameFr(doc.month) : payrollMonthNameAr(doc.month);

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

  const metaLines = [
    [t.ordonnateur, doc.ordonnateurCode],
    [t.fiscalYear, String(doc.year)],
    [t.mandatNo, doc.parentHawalaNo],
    [t.mandatDate, doc.mandatDate],
    [t.corps, t.corpsMixed],
    [t.subject, subject],
    [t.cases, '01'],
  ]
    .map(([k, v]) => `<div><span class="k">${esc(k)} :</span> ${esc(v)}</div>`)
    .join('\n');

  const rows = doc.lines
    .map((r) => {
      const acc = fr ? r.label_fr : r.label_ar;
      return `<tr>
        <td class="c">${esc(r.hawalaNo)}</td>
        <td>${esc(acc)}</td>
        <td class="num">${esc(fmtDa(r.patronal))}</td>
      </tr>`;
    })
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
    <div class="treas">
      <div><span class="k">${esc(t.treasurer)} :</span> ${esc(treasurer)}</div>
      <div><span class="k">RIP / BIP :</span> ${esc(m.compte_tresor)}</div>
      <div><span class="k">RIT :</span> ${esc(m.rit)}</div>
      <div><span class="k">NIF :</span> ${esc(m.nif)}</div>
    </div>
    ${lolfTable}
  </div>
  <table class="pay">
    <thead>
      <tr>
        <th>${esc(t.hawalaCol)}</th>
        <th>${esc(t.accountCol)}</th>
        <th>${esc(t.amountCol)}</th>
      </tr>
    </thead>
    <tbody>
      ${rows}
      <tr class="tot">
        <td colspan="2">${esc(t.total)}</td>
        <td class="num">${esc(fmtDa(doc.totalPatronal))}</td>
      </tr>
    </tbody>
  </table>
  <div class="words">
    ${amountWordsLineHtml(t.stopAt, words, fr ? 'fr' : 'ar', esc)}
  </div>
  <div class="ss-box">
    ${esc(t.ssBody)} — ${esc(t.salaryOf)} ${esc(monthName)} ${esc(String(doc.year))}
  </div>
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
      <div class="lab">${esc(recap.fiscalYear)} ${esc(String(doc.year))}</div>
      <div class="line"></div>
    </div>
  </div>
</section>
</body>
</html>`;
}
