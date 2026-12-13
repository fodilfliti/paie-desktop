/**
 * HTML for états matrices (A3 landscape) + fiche d'engagement (A4 portrait).
 */
import type { FicheEngagementDocument, MatrixDocument } from './etatsMatrices';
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

export function buildEtatsMatricesHtml(
  doc: MatrixDocument,
  locale: DocumentLocale = 'ar',
): string {
  const fr = locale === 'fr';
  const title = fr ? doc.title_fr : doc.title_ar;
  const showChange = doc.kind === 'complementaire';

  const L = fr
    ? {
        mat: 'Matricule',
        name: 'Nom',
        grade: 'Grade',
        family: 'Situation',
        kids: 'Enf.',
        kind: 'Type',
        sp: 'SP',
        primes: 'Primes',
        base: 'Base',
        ss: 'SS',
        irg: 'IRG',
        net: 'Net',
        chg: 'Mouvement',
        total: 'Total',
        head: 'Lignes',
        ord: 'Ordonnateur',
        prog: 'LOLF',
      }
    : {
        mat: 'الرقم',
        name: 'الاسم',
        grade: 'الرتبة',
        family: 'الحالة',
        kids: 'أبناء',
        kind: 'النوع',
        sp: 'أساسي',
        primes: 'منح',
        base: 'قاعدة',
        ss: 'ضمان',
        irg: 'ضريبة',
        net: 'صافي',
        chg: 'الحركة',
        total: 'المجموع',
        head: 'الأسطر',
        ord: 'الآمر بالصرف',
        prog: 'رموز البرنامج',
      };

  const body = doc.rows
    .map(
      (r) => `<tr class="chg-${r.changeKind}">
      <td class="n">${r.lineNo}</td>
      <td>${esc(r.matricule)}</td>
      <td class="name">${esc(r.fullName)}</td>
      <td>${esc(r.gradeLabel)}</td>
      <td>${esc(r.familyStatus)}</td>
      <td class="n">${r.childrenCount}</td>
      <td>${esc(fr ? r.workerKind_fr : r.workerKind_ar)}</td>
      ${showChange ? `<td>${esc(fr ? r.changeLabel_fr : r.changeLabel_ar)}</td>` : ''}
      <td class="num">${esc(fmtDa(r.salairePrincipal))}</td>
      <td class="num">${esc(fmtDa(r.totalPrimes))}</td>
      <td class="num">${esc(fmtDa(r.baseImposable))}</td>
      <td class="num">${esc(fmtDa(r.ss))}</td>
      <td class="num">${esc(fmtDa(r.irg))}</td>
      <td class="num">${esc(fmtDa(r.net))}</td>
    </tr>`,
    )
    .join('\n');

  const colSpan = showChange ? 8 : 7;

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
tr.tot { font-weight: 700; background: #f3f3f3; }
tr.chg-entree { background: #e8f5e9; }
tr.chg-sortie { background: #ffebee; }
tr.chg-regularisation { background: #fff8e1; }
.hint { font-size: 7pt; color: #555; margin-top: 6px; }
</style>
</head>
<body>
${printPaperHintHtml(locale, 'a3-landscape')}
<section class="page">
  <h1>${esc(title)}</h1>
  <div class="meta">
    <span>${esc(L.ord)}: <strong>${esc(doc.ordonnateurCode)}</strong></span>
    ${doc.programCodes ? `<span>${esc(L.prog)}: <strong>${esc(doc.programCodes)}</strong></span>` : ''}
    <span>${esc(L.head)}: <strong>${doc.headcount}</strong></span>
    <span>${esc(doc.printDate)}</span>
  </div>
  <table>
    <thead>
      <tr>
        <th>#</th><th>${esc(L.mat)}</th><th>${esc(L.name)}</th><th>${esc(L.grade)}</th>
        <th>${esc(L.family)}</th><th>${esc(L.kids)}</th><th>${esc(L.kind)}</th>
        ${showChange ? `<th>${esc(L.chg)}</th>` : ''}
        <th>${esc(L.sp)}</th><th>${esc(L.primes)}</th><th>${esc(L.base)}</th>
        <th>${esc(L.ss)}</th><th>${esc(L.irg)}</th><th>${esc(L.net)}</th>
      </tr>
    </thead>
    <tbody>
      ${body}
      <tr class="tot">
        <td colspan="${colSpan}">${esc(L.total)}</td>
        <td class="num">${esc(fmtDa(doc.totalSp))}</td>
        <td class="num">${esc(fmtDa(doc.totalPrimes))}</td>
        <td class="num">${esc(fmtDa(doc.totalBase))}</td>
        <td class="num">${esc(fmtDa(doc.totalSs))}</td>
        <td class="num">${esc(fmtDa(doc.totalIrg))}</td>
        <td class="num">${esc(fmtDa(doc.totalNet))}</td>
      </tr>
    </tbody>
  </table>
  <p class="hint">${esc(
    fr
      ? 'Format pratique OjorDesk (Instruction 1995) — ajuster après validation papier locale.'
      : 'تنسيق عملي OjorDesk (تعليمة 1995) — يُضبط بعد التحقق من النموذج الورقي.',
  )}</p>
</section>
</body>
</html>`;
}

export function buildFicheEngagementHtml(
  doc: FicheEngagementDocument,
  locale: DocumentLocale = 'ar',
): string {
  const fr = locale === 'fr';
  const title = fr ? doc.title_fr : doc.title_ar;
  const period = `${fr ? payrollMonthNameFr(doc.month) : payrollMonthNameAr(doc.month)} ${doc.year}`;

  const L = fr
    ? {
        period: 'Période',
        ord: 'Ordonnateur',
        chap: 'Chapitre',
        art: 'Article (traitement)',
        artInd: 'Article (indemnités)',
        artFam: 'Article (AF)',
        prog: 'Codes programme',
        head: 'Effectif',
        sp: 'Salaires principaux',
        primes: 'Primes / indemnités',
        base: 'Base imposable',
        ss: 'SS salarié',
        irg: 'IRG',
        net: 'Net à payer',
        hint: 'Imputation depuis Admin → Organisation (bloc Trésor).',
        stamps: 'ENGAGEMENT → LIQUIDATION → MANDATEMENT',
      }
    : {
        period: 'الفترة',
        ord: 'الآمر بالصرف',
        chap: 'الباب',
        art: 'البند (راتب)',
        artInd: 'البند (تعويضات)',
        artFam: 'البند (منح عائلية)',
        prog: 'رموز البرنامج',
        head: 'العدد',
        sp: 'الأجور الأساسية',
        primes: 'المنح / التعويضات',
        base: 'القاعدة الخاضعة',
        ss: 'الضمان (أجير)',
        irg: 'الضريبة',
        net: 'الصافي للدفع',
        hint: 'التخصيص من الإدارة → المؤسسة (كتلة الخزينة).',
        stamps: 'التزام ← تصفية ← حوالة',
      };

  const row = (lab: string, val: string) =>
    `<div class="row"><span>${esc(lab)}</span><strong>${esc(val)}</strong></div>`;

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
h1 { font-size: 14pt; text-align: center; }
.box { border: 1px solid #000; padding: 10px 14px; margin: 10px 0; }
.row { display: flex; justify-content: space-between; gap: 12px; margin: 6px 0; }
.row.tot { font-weight: 700; font-size: 12pt; margin-top: 12px; border-top: 1px solid #000; padding-top: 8px; }
.stamps { margin-top: 18px; text-align: center; font-weight: 700; border: 2px dashed #333; padding: 12px; }
.hint { font-size: 8pt; color: #555; margin-top: 10px; }
</style>
</head>
<body>
${printPaperHintHtml(locale, 'a4-portrait')}
<section class="page">
  <h1>${esc(title)}</h1>
  <div class="box">
    ${row(L.period, period)}
    ${row(L.ord, doc.ordonnateurCode)}
    ${row(L.chap, doc.chapitre)}
    ${row(L.art, `${doc.articleSalaryCode} — ${fmtDa(doc.totalSp)}`)}
    ${row(L.artInd, `${doc.articleIndemnityCode} — ${fmtDa(doc.totalPrimes)}`)}
    ${row(L.artFam, doc.articleFamilyCode)}
    ${doc.programCodes ? row(L.prog, doc.programCodes) : ''}
    ${row(L.head, String(doc.headcount))}
    ${row(L.sp, fmtDa(doc.totalSp))}
    ${row(L.primes, fmtDa(doc.totalPrimes))}
    ${row(L.base, fmtDa(doc.totalBase))}
    ${row(L.ss, fmtDa(doc.totalSs))}
    ${row(L.irg, fmtDa(doc.totalIrg))}
    <div class="row tot"><span>${esc(L.net)}</span><strong>${esc(fmtDa(doc.totalNet))}</strong></div>
  </div>
  <div class="stamps">${esc(L.stamps)}</div>
  <p class="hint">${esc(L.hint)}</p>
  <div>${esc(doc.printDate)}</div>
</section>
</body>
</html>`;
}
