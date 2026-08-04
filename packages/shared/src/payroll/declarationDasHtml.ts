/**
 * Thin HTML summary for DECL2 — DAS annuelle.
 */
import type { DeclarationDasDocument } from './declarationDas';
import type { DocumentLocale } from './decompteHtml';
import { pageGeometryCss, printPaperHintHtml } from '../print/pageGeometry';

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

export function buildDeclarationDasHtml(
  doc: DeclarationDasDocument,
  locale: DocumentLocale = 'ar',
): string {
  const fr = locale === 'fr';
  const title = fr ? doc.title_fr : doc.title_ar;
  const republic = fr ? doc.org.republic_fr : doc.org.republic_ar;
  const ministry = fr ? doc.org.ministry_fr : doc.org.ministry_ar;
  const office = fr ? doc.org.office_fr : doc.org.office_ar;
  const place = fr ? doc.org.place_fr : doc.org.place_ar;

  const L = fr
    ? {
        mat: 'Matricule',
        name: 'Nom',
        kind: 'Type',
        months: 'Mois',
        base: 'Base',
        irg: 'IRG',
        ss: 'SS',
        total: 'Total',
        head: 'Effectif',
        ord: 'Ordonnateur',
        hint: 'Export Excel recommandé pour archivage / dépôt.',
      }
    : {
        mat: 'الرقم',
        name: 'الاسم',
        kind: 'النوع',
        months: 'الأشهر',
        base: 'القاعدة',
        irg: 'الضريبة',
        ss: 'الضمان',
        total: 'المجموع',
        head: 'العدد',
        ord: 'الآمر بالصرف',
        hint: 'يُفضّل تصدير Excel للأرشفة / الإيداع.',
      };

  const body = doc.rows
    .map(
      (r) => `<tr>
      <td class="n">${r.lineNo}</td>
      <td>${esc(r.matricule)}</td>
      <td class="name">${esc(r.fullName)}</td>
      <td>${esc(fr ? r.workerKind_fr : r.workerKind_ar)}</td>
      <td class="n">${r.monthsPresent}</td>
      <td class="num">${esc(fmtDa(r.totalBase))}</td>
      <td class="num">${esc(fmtDa(r.totalIrg))}</td>
      <td class="num">${esc(fmtDa(r.totalSs))}</td>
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
body { margin: 0; font-family: Arial, "Segoe UI", Tahoma, sans-serif; font-size: 8pt; }
.page { direction: rtl; padding: 4mm; }
.lang-fr .page { direction: ltr; }
.hdr { text-align: center; font-weight: 700; margin-bottom: 6px; }
h1 { font-size: 12pt; text-align: center; }
.meta { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 6px; }
table { width: 100%; border-collapse: collapse; }
th, td { border: 1px solid #000; padding: 2px 3px; }
th { background: #f0f0f0; }
td.n, td.num { text-align: center; font-variant-numeric: tabular-nums; }
tr.tot { font-weight: 700; background: #f3f3f3; }
.hint { margin-top: 6px; font-size: 8pt; color: #444; }
</style>
</head>
<body>
${printPaperHintHtml(locale, 'a4-landscape')}
<section class="page">
  <header class="hdr">
    <div>${esc(republic)}</div>
    <div>${esc(ministry)}</div>
    <div>${esc(office)}</div>
    <div>${esc(place)}</div>
  </header>
  <h1>${esc(title)}</h1>
  <div class="meta">
    <span>${esc(L.ord)}: <strong>${esc(doc.ordonnateurCode)}</strong></span>
    <span>${esc(L.head)}: <strong>${doc.headcount}</strong></span>
    <span>${esc(doc.printDate)}</span>
  </div>
  <table>
    <thead>
      <tr>
        <th>#</th><th>${esc(L.mat)}</th><th>${esc(L.name)}</th><th>${esc(L.kind)}</th>
        <th>${esc(L.months)}</th><th>${esc(L.base)}</th><th>${esc(L.irg)}</th><th>${esc(L.ss)}</th>
      </tr>
    </thead>
    <tbody>
      ${body}
      <tr class="tot">
        <td colspan="5">${esc(L.total)}</td>
        <td class="num">${esc(fmtDa(doc.totalBase))}</td>
        <td class="num">${esc(fmtDa(doc.totalIrg))}</td>
        <td class="num">${esc(fmtDa(doc.totalSs))}</td>
      </tr>
    </tbody>
  </table>
  <p class="hint">${esc(L.hint)}</p>
</section>
</body>
</html>`;
}
