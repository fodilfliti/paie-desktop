/**
 * HTML for EFF — état des effectifs (A4 portrait).
 */
import type { EffectifDocument } from './etatEffectifs';
import type { DocumentLocale } from './decompteHtml';
import { pageGeometryCss, printPaperHintHtml } from '../print/pageGeometry';

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildEtatEffectifsHtml(
  doc: EffectifDocument,
  locale: DocumentLocale = 'ar',
): string {
  const fr = locale === 'fr';
  const title = fr ? doc.title_fr : doc.title_ar;
  const L = fr
    ? {
        grade: 'Grade / emploi',
        tit: 'Titulaires',
        cont: 'Contractuels',
        tot: 'Total',
        ord: 'Ordonnateur',
        prog: 'Codes programme',
        chap: 'Chapitre',
        head: 'Effectif',
        hint: 'État pratique OjorDesk (préparation budgétaire) — pas un clone WBULOLF.',
      }
    : {
        grade: 'الرتبة / المنصب',
        tit: 'مرسمون',
        cont: 'متعاقدون',
        tot: 'المجموع',
        ord: 'الآمر بالصرف',
        prog: 'رموز البرنامج',
        chap: 'الباب',
        head: 'التعداد',
        hint: 'حالة عملية OjorDesk (تحضير الميزانية) — ليست نسخة WBULOLF.',
      };

  const body = doc.rows
    .map(
      (r) => `<tr>
      <td class="n">${r.lineNo}</td>
      <td>${esc(r.gradeLabel)}</td>
      <td class="n">${r.titulaire}</td>
      <td class="n">${r.contractuel}</td>
      <td class="n">${r.total}</td>
    </tr>`,
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="${locale}" class="${fr ? 'lang-fr' : 'lang-ar'}">
<head>
<meta charset="utf-8"/>
<title>${esc(title)}</title>
<style>
${pageGeometryCss('a4-portrait')}
* { box-sizing: border-box; }
body { margin: 0; font-family: Arial, "Segoe UI", Tahoma, sans-serif; font-size: 10pt; }
.page { direction: rtl; padding: 10mm; }
.lang-fr .page { direction: ltr; }
h1 { font-size: 14pt; text-align: center; margin: 0 0 10px; }
.meta { display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 10px; font-size: 9pt; }
table { width: 100%; border-collapse: collapse; }
th, td { border: 1px solid #000; padding: 4px 6px; }
th { background: #eee; }
td.n { text-align: center; font-variant-numeric: tabular-nums; }
tr.tot { font-weight: 700; background: #f3f3f3; }
.hint { font-size: 8pt; color: #555; margin-top: 10px; }
</style>
</head>
<body>
${printPaperHintHtml(locale, 'a4-portrait')}
<section class="page">
  <h1>${esc(title)}</h1>
  <div class="meta">
    <span>${esc(L.ord)}: <strong>${esc(doc.ordonnateurCode)}</strong></span>
    ${doc.chapitre ? `<span>${esc(L.chap)}: <strong>${esc(doc.chapitre)}</strong></span>` : ''}
    ${doc.programCodes ? `<span>${esc(L.prog)}: <strong>${esc(doc.programCodes)}</strong></span>` : ''}
    <span>${esc(L.head)}: <strong>${doc.totalAll}</strong></span>
    <span>${esc(doc.printDate)}</span>
  </div>
  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>${esc(L.grade)}</th>
        <th>${esc(L.tit)}</th>
        <th>${esc(L.cont)}</th>
        <th>${esc(L.tot)}</th>
      </tr>
    </thead>
    <tbody>
      ${body}
      <tr class="tot">
        <td colspan="2">${esc(L.tot)}</td>
        <td class="n">${doc.totalTitulaire}</td>
        <td class="n">${doc.totalContractuel}</td>
        <td class="n">${doc.totalAll}</td>
      </tr>
    </tbody>
  </table>
  <p class="hint">${esc(L.hint)}</p>
</section>
</body>
</html>`;
}
