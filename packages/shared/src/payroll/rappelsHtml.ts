/**
 * HTML for RAP — état modificatif des rappels (A3 landscape).
 */
import type { RappelDocument } from './rappels';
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

export function buildRappelHtml(
  doc: RappelDocument,
  locale: DocumentLocale = 'ar',
): string {
  const fr = locale === 'fr';
  const title = fr ? doc.title_fr : doc.title_ar;
  const L = fr
    ? {
        mat: 'Matricule',
        name: 'Nom',
        months: 'Mois',
        paidSp: 'SP payé',
        dueSp: 'SP dû',
        dSp: 'Δ SP',
        paidP: 'Primes payées',
        dueP: 'Primes dues',
        dP: 'Δ Primes',
        paidN: 'Net payé',
        dueN: 'Net dû',
        dN: 'Δ Net',
        total: 'Total',
        ord: 'Ordonnateur',
        pts: 'Valeur du point',
        head: 'Bénéficiaires',
        hint: 'Écart moteur (ancien vs nouveau point). Pas d’archive multi-barème 1989.',
      }
    : {
        mat: 'الرقم',
        name: 'الاسم',
        months: 'أشهر',
        paidSp: 'أساسي مدفوع',
        dueSp: 'أساسي مستحق',
        dSp: 'فرق أساسي',
        paidP: 'منح مدفوعة',
        dueP: 'منح مستحقة',
        dP: 'فرق منح',
        paidN: 'صافي مدفوع',
        dueN: 'صافي مستحق',
        dN: 'فرق صافي',
        total: 'المجموع',
        ord: 'الآمر بالصرف',
        pts: 'قيمة النقطة',
        head: 'المستفيدون',
        hint: 'فرق المحرك (نقطة قديمة vs جديدة). ليست أرشيفاً متعدد البراميل منذ 1989.',
      };

  const body = doc.rows
    .map(
      (r) => `<tr>
      <td class="n">${r.lineNo}</td>
      <td>${esc(r.matricule)}</td>
      <td class="name">${esc(r.fullName)}</td>
      <td class="n">${r.monthsCount}</td>
      <td class="num">${esc(fmtDa(r.paidSp))}</td>
      <td class="num">${esc(fmtDa(r.dueSp))}</td>
      <td class="num delta">${esc(fmtDa(r.deltaSp))}</td>
      <td class="num">${esc(fmtDa(r.paidPrimes))}</td>
      <td class="num">${esc(fmtDa(r.duePrimes))}</td>
      <td class="num delta">${esc(fmtDa(r.deltaPrimes))}</td>
      <td class="num">${esc(fmtDa(r.paidNet))}</td>
      <td class="num">${esc(fmtDa(r.dueNet))}</td>
      <td class="num delta">${esc(fmtDa(r.deltaNet))}</td>
    </tr>`,
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="${locale}" class="${fr ? 'lang-fr' : 'lang-ar'}">
<head>
<meta charset="utf-8"/>
<title>${esc(title)}</title>
<style>
${pageGeometryCss('a3-landscape')}
* { box-sizing: border-box; }
body { margin: 0; font-family: Arial, "Segoe UI", Tahoma, sans-serif; font-size: 7.5pt; }
.page { direction: rtl; padding: 4mm; }
.lang-fr .page { direction: ltr; }
h1 { font-size: 12pt; text-align: center; margin: 4px 0 8px; }
.meta { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 6px; }
table { width: 100%; border-collapse: collapse; }
th, td { border: 1px solid #000; padding: 1px 3px; }
th { background: #eee; font-weight: 700; }
td.n, td.num { text-align: center; font-variant-numeric: tabular-nums; }
td.delta { font-weight: 700; background: #fff8e1; }
tr.tot { font-weight: 700; background: #f3f3f3; }
.hint { font-size: 7pt; color: #555; margin-top: 6px; }
</style>
</head>
<body>
${printPaperHintHtml(locale, 'a3-landscape')}
<section class="page">
  <h1>${esc(title)}</h1>
  <div class="meta">
    <span>${esc(L.ord)}: <strong>${esc(doc.ordonnateurCode)}</strong></span>
    <span>${esc(L.pts)}: <strong>${esc(String(doc.oldPointValue))} → ${esc(String(doc.newPointValue))}</strong></span>
    <span>${esc(L.head)}: <strong>${doc.headcount}</strong></span>
    <span>${esc(doc.printDate)}</span>
  </div>
  <table>
    <thead>
      <tr>
        <th>#</th><th>${esc(L.mat)}</th><th>${esc(L.name)}</th><th>${esc(L.months)}</th>
        <th>${esc(L.paidSp)}</th><th>${esc(L.dueSp)}</th><th>${esc(L.dSp)}</th>
        <th>${esc(L.paidP)}</th><th>${esc(L.dueP)}</th><th>${esc(L.dP)}</th>
        <th>${esc(L.paidN)}</th><th>${esc(L.dueN)}</th><th>${esc(L.dN)}</th>
      </tr>
    </thead>
    <tbody>
      ${body}
      <tr class="tot">
        <td colspan="6">${esc(L.total)}</td>
        <td class="num delta">${esc(fmtDa(doc.totalDeltaSp))}</td>
        <td colspan="2"></td>
        <td class="num delta">${esc(fmtDa(doc.totalDeltaPrimes))}</td>
        <td colspan="2"></td>
        <td class="num delta">${esc(fmtDa(doc.totalDeltaNet))}</td>
      </tr>
    </tbody>
  </table>
  <p class="hint">${esc(L.hint)}</p>
</section>
</body>
</html>`;
}
