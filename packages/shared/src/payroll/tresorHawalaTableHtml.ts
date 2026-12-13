/**
 * A4 landscape HTML for جدول الحوالات (photo bordereau of hawala groups).
 */
import type { DocumentLocale } from './decompteHtml';
import { pageGeometryCss } from '../print/pageGeometry';
import type { TresorHawalaTableDocument } from './tresorHawalaTable';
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

function stripLeadZeros(code: string | undefined): string {
  const s = (code ?? '').trim();
  if (!s) return '';
  const stripped = s.replace(/^0+/, '');
  return stripped || '0';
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
    republic: 'الجمهورية الجزائرية الديمقراطية الشعبية',
    title: 'جدول الحوالات',
    ordonnateur: 'رمز الأمر بالصرف',
    year: 'سنة التسيير',
    tableNo: 'رقم جدول الحوالة',
    tableDate: 'تاريخ جدول الحوالة',
    accountant: 'المحاسب المختص',
    portfolio: 'المحفظة',
    program: 'البرنامج',
    activity: 'النشاط',
    subProgram: 'البرنامج الفرعي',
    serial: 'رقم التسلسلي للحوالة',
    account: 'حساب',
    classCode: 'الصنف',
    article: 'الصنف الفرعي',
    classAmount: 'الحوالة',
    hawalaAmount: 'مبلغ الحوالة',
    ordonnateurSign: 'الأمر بالصرف',
    accountantSign: 'المحاسب العمومي المختص',
  },
  fr: {
    republic: 'RÉPUBLIQUE ALGÉRIENNE DÉMOCRATIQUE ET POPULAIRE',
    title: 'Tableau des mandats',
    ordonnateur: 'Code ordonnateur',
    year: 'Exercice',
    tableNo: 'N° tableau des mandats',
    tableDate: 'Date du tableau',
    accountant: 'Comptable assignataire',
    portfolio: 'Portefeuille',
    program: 'Programme',
    activity: 'Activité',
    subProgram: 'Sous-programme',
    serial: 'N° séquentiel du mandat',
    account: 'Compte',
    classCode: 'Classe',
    article: 'Sous-classe',
    classAmount: 'Mandat',
    hawalaAmount: 'Montant du mandat',
    ordonnateurSign: 'Ordonnateur',
    accountantSign: 'Comptable public compétent',
  },
} as const;

const CSS = `
${pageGeometryCss('a4-landscape')}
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
.top {
  text-align: center;
  font-weight: 700;
  font-size: 11pt;
  margin-bottom: 3mm;
}
.top .republic { font-weight: 700; font-size: calc(11pt + 4px); }
.top .republic-fr { font-weight: 700; font-size: calc(9pt + 4px); margin-top: 1px; letter-spacing: 0.02em; }
.top .t1 { font-size: 13pt; margin-top: 1mm; }
.top .t2 { font-size: 10pt; margin-top: 1mm; }
.meta {
  display: flex;
  justify-content: space-between;
  gap: 8mm;
  margin-bottom: 3mm;
  font-size: 9pt;
}
.meta table { border-collapse: collapse; }
.meta td { padding: 0.6mm 2mm; vertical-align: top; }
.meta .k { font-weight: 700; white-space: nowrap; }
.meta .code { font-variant-numeric: tabular-nums; font-weight: 700; }
table.lolf3 {
  border-collapse: collapse;
  font-size: 8.5pt;
  min-width: 92mm;
}
table.lolf3 th, table.lolf3 td {
  border: 1px solid #000;
  padding: 1.4mm 2mm;
  vertical-align: middle;
}
table.lolf3 th { font-weight: 700; text-align: center; }
table.lolf3 .c { text-align: center !important; font-variant-numeric: tabular-nums; }
table.grid {
  width: 100%;
  border-collapse: collapse;
  font-size: 8.5pt;
}
table.grid th, table.grid td {
  border: 1px solid #000;
  padding: 1.4mm 1.6mm;
  vertical-align: middle;
}
table.grid th {
  font-weight: 700;
  text-align: center;
  background: transparent;
}
td.c { text-align: center !important; }
td.num {
  text-align: center !important;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
td.total {
  font-weight: 700;
  text-align: center !important;
  font-variant-numeric: tabular-nums;
}
tr.grand td { font-weight: 700; }
.foot {
  display: grid;
  grid-template-columns: 1fr 1fr;
  margin-top: 8mm;
  font-weight: 700;
  text-align: center;
}
.foot .sub { margin-top: 8mm; font-size: 9pt; }
`;

export function buildTresorHawalaTableHtml(
  doc: TresorHawalaTableDocument,
  locale: DocumentLocale = 'ar',
): string {
  const fr = locale === 'fr';
  const t = fr ? L.fr : L.ar;
  const PL = paieListLabels(locale);
  const accountant = fr ? doc.accountant_fr : doc.accountant_ar;
  const subject = fr ? doc.subject_fr : doc.subject_ar;
  const ministry = fr ? doc.org.ministry_fr : doc.org.ministry_ar;
  const direction = fr ? doc.org.direction_fr : doc.org.direction_ar;
  const office = fr ? doc.org.office_fr : doc.org.office_ar;
  const m = doc.meta;
  const lolfTable = lolf3TableHtml(
    [
      [ministry, stripLeadZeros(m.program_portfolio ?? DEFAULT_TRESOR_META.program_portfolio), PL.portfolio],
      [direction, stripLeadZeros(m.program ?? DEFAULT_TRESOR_META.program), PL.program],
      [office, stripLeadZeros(m.sub_program ?? DEFAULT_TRESOR_META.sub_program), PL.subProgram],
      ['', stripLeadZeros(m.activity ?? DEFAULT_TRESOR_META.activity), PL.activity],
      ['', stripLeadZeros(m.sub_activity ?? DEFAULT_TRESOR_META.sub_activity), PL.subActivity],
    ],
    locale,
  );

  const bodyRows: string[] = [];
  for (const row of doc.rows) {
    const acc = fr ? row.accountLabel_fr : row.accountLabel_ar;
    const n = Math.max(1, row.lines.length);
    row.lines.forEach((ln, i) => {
      const first = i === 0;
      bodyRows.push(`<tr>
        ${
          first
            ? `<td class="c" rowspan="${n}">${esc(row.mandatNo)}</td>
        <td class="c" rowspan="${n}">${esc(acc)}</td>
        <td class="c" rowspan="${n}">${esc(row.subProgram)}</td>`
            : ''
        }
        <td class="c">${esc(ln.classCode)}</td>
        <td class="c">${esc(ln.articleCode)}</td>
        <td class="num">${esc(fmtDa(ln.amount))}</td>
        ${
          first
            ? `<td class="total" rowspan="${n}">${esc(fmtDa(row.total))}</td>`
            : ''
        }
      </tr>`);
    });
  }

  return `<!DOCTYPE html>
<html lang="${locale}" dir="${fr ? 'ltr' : 'rtl'}">
<head>
<meta charset="utf-8"/>
<title>${esc(t.title)}</title>
<style>${CSS}</style>
</head>
<body class="${fr ? 'lang-fr' : ''}">
<section class="page">
  <header class="top">
    ${tresorRepublicHeaderHtml(doc.org)}
    <div class="t1">${esc(t.title)}</div>
    <div class="t2">${esc(subject)}</div>
  </header>
  <div class="meta">
    <table>
      <tr><td class="k">${esc(t.ordonnateur)}</td><td class="code">${esc(doc.ordonnateurCode)}</td></tr>
      <tr><td class="k">${esc(t.year)}</td><td class="code">${esc(String(doc.year))}</td></tr>
      <tr><td class="k">${esc(t.tableNo)}</td><td class="code">${esc(doc.tableNo)}</td></tr>
      <tr><td class="k">${esc(t.tableDate)}</td><td class="code">${esc(doc.tableDate)}</td></tr>
      <tr><td class="k">${esc(t.accountant)}</td><td>${esc(accountant)}</td></tr>
    </table>
    ${lolfTable}
  </div>
  <table class="grid">
    <thead>
      <tr>
        <th>${esc(t.serial)}</th>
        <th>${esc(t.account)}</th>
        <th>${esc(t.subProgram)}</th>
        <th>${esc(t.classCode)}</th>
        <th>${esc(t.article)}</th>
        <th>${esc(t.classAmount)}</th>
        <th>${esc(t.hawalaAmount)}</th>
      </tr>
    </thead>
    <tbody>
      ${bodyRows.join('\n')}
      <tr class="grand">
        <td colspan="6">${esc(subject)}</td>
        <td class="total">${esc(fmtDa(doc.grandTotal))}</td>
      </tr>
    </tbody>
  </table>
  <footer class="foot">
    <div>
      <div>${esc(t.ordonnateurSign)}</div>
      <div class="sub">………………</div>
    </div>
    <div>
      <div>${esc(t.accountantSign)}</div>
      <div class="sub">………………</div>
    </div>
  </footer>
</section>
</body>
</html>`;
}
