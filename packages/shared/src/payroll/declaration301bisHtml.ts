/**
 * HTML for DECL1 — 301 bis / G29 IRG list (A4 landscape).
 */
import type { Declaration301Document } from './declaration301bis';
import type { DocumentLocale } from './decompteHtml';
import { pageGeometryCss, printPaperHintHtml } from '../print/pageGeometry';
import { payrollMonthNameAr, payrollMonthNameFr } from './payrollMonthNames';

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

export function buildDeclaration301Html(
  doc: Declaration301Document,
  locale: DocumentLocale = 'ar',
): string {
  const fr = locale === 'fr';
  const title = fr ? doc.title_fr : doc.title_ar;
  const republic = fr ? doc.org.republic_fr : doc.org.republic_ar;
  const ministry = fr ? doc.org.ministry_fr : doc.org.ministry_ar;
  const office = fr ? doc.org.office_fr : doc.org.office_ar;
  const place = fr ? doc.org.place_fr : doc.org.place_ar;
  const period = `${fr ? payrollMonthNameFr(doc.month) : payrollMonthNameAr(doc.month)} ${doc.year}`;

  const L = fr
    ? {
        mat: 'Matricule',
        name: 'Nom',
        kind: 'Type',
        base: 'Base imposable',
        irg: 'IRG',
        total: 'Total',
        head: 'Effectif',
        ord: 'Ordonnateur',
      }
    : {
        mat: 'الرقم',
        name: 'الاسم',
        kind: 'النوع',
        base: 'القاعدة الخاضعة',
        irg: 'الضريبة',
        total: 'المجموع',
        head: 'العدد',
        ord: 'الآمر بالصرف',
      };

  const body = doc.rows
    .map(
      (r) => `<tr>
      <td class="n">${r.lineNo}</td>
      <td>${esc(r.matricule)}</td>
      <td class="name">${esc(r.fullName)}</td>
      <td>${esc(fr ? r.workerKind_fr : r.workerKind_ar)}</td>
      <td class="num">${esc(fmtDa(r.baseImposable))}</td>
      <td class="num">${esc(fmtDa(r.irg))}</td>
    </tr>`,
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="${locale}" class="${fr ? 'lang-fr' : 'lang-ar'}">
<head>
<meta charset="utf-8"/>
<title>${esc(title)}</title>
<style>
${pageGeometryCss('a4-landscape')}
* { box-sizing: border-box; }
body { margin: 0; font-family: Arial, "Segoe UI", Tahoma, sans-serif; font-size: 9pt; }
.page { direction: rtl; padding: 4mm; }
.lang-fr .page { direction: ltr; }
.hdr { text-align: center; font-weight: 700; line-height: 1.3; margin-bottom: 8px; }
.hdr .wilaya { text-decoration: underline; }
h1 { font-size: 13pt; text-align: center; margin: 6px 0; }
.meta { display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 8px; font-size: 9pt; }
table { width: 100%; border-collapse: collapse; font-size: 8pt; }
th, td { border: 1px solid #000; padding: 2px 4px; }
th { font-weight: 700; background: #f0f0f0; }
td.n, td.num { text-align: center; font-variant-numeric: tabular-nums; }
td.name { text-align: ${fr ? 'left' : 'right'}; }
tr.tot { font-weight: 700; background: #f3f3f3; }
</style>
</head>
<body>
${printPaperHintHtml(locale, 'a4-landscape')}
<section class="page">
  <header class="hdr">
    <div>${esc(republic)}</div>
    <div>${esc(ministry)}</div>
    <div>${esc(office)}</div>
    <div class="wilaya">${esc(place)}</div>
  </header>
  <h1>${esc(title)}</h1>
  <div class="meta">
    <span>${esc(period)}</span>
    <span>${esc(L.ord)}: <strong>${esc(doc.ordonnateurCode)}</strong></span>
    <span>${esc(L.head)}: <strong>${doc.headcount}</strong></span>
    <span>${esc(doc.printDate)}</span>
  </div>
  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>${esc(L.mat)}</th>
        <th>${esc(L.name)}</th>
        <th>${esc(L.kind)}</th>
        <th>${esc(L.base)}</th>
        <th>${esc(L.irg)}</th>
      </tr>
    </thead>
    <tbody>
      ${body}
      <tr class="tot">
        <td colspan="4">${esc(L.total)}</td>
        <td class="num">${esc(fmtDa(doc.totalBase))}</td>
        <td class="num">${esc(fmtDa(doc.totalIrg))}</td>
      </tr>
    </tbody>
  </table>
</section>
</body>
</html>`;
}
