/**
 * HTML for DECL3 — G50-style IRG remittance (A4 portrait).
 */
import type { DeclarationG50Document } from './declarationG50';
import type { DocumentLocale } from './decompteHtml';
import { AMOUNT_WORDS_CSS, amountWordsLineHtml } from './amountWordsLine';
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

export function buildDeclarationG50Html(
  doc: DeclarationG50Document,
  locale: DocumentLocale = 'ar',
): string {
  const fr = locale === 'fr';
  const title = fr ? doc.title_fr : doc.title_ar;
  const republic = fr ? doc.org.republic_fr : doc.org.republic_ar;
  const ministry = fr ? doc.org.ministry_fr : doc.org.ministry_ar;
  const office = fr ? doc.org.office_fr : doc.org.office_ar;
  const place = fr ? doc.org.place_fr : doc.org.place_ar;
  const words = fr ? doc.amountInWords_fr : doc.amountInWords_ar;
  const period = `${String(doc.month).padStart(2, '0')}/${doc.year}`;

  const L = fr
    ? {
        period: 'Période',
        ord: 'Code ordonnateur',
        head: 'Nombre de bénéficiaires',
        base: 'Total base imposable',
        ss: 'Total SS salarié',
        irg: 'Total IRG à verser',
        stamps: 'EMISSION → LIQUIDATION → À PAYER',
        hint: 'Récapitulatif interne — saisie Jibayatic manuelle (pas de paiement en ligne).',
      }
    : {
        period: 'الفترة',
        ord: 'رمز الآمر بالصرف',
        head: 'عدد المستفيدين',
        base: 'مجموع القاعدة الخاضعة',
        ss: 'مجموع الضمان (أجير)',
        irg: 'مجموع IRG للدفع',
        stamps: 'إصدار ← تصفية ← للدفع',
        hint: 'ملخص داخلي — إدخال جباياتك يدوياً (بدون دفع إلكتروني).',
      };

  return `<!DOCTYPE html>
<html lang="${locale}" class="${fr ? 'lang-fr' : 'lang-ar'}">
<head>
<meta charset="utf-8"/>
<title>${esc(title)}</title>
<style>
${pageGeometryCss('a4-portrait')}
* { box-sizing: border-box; }
body { margin: 0; font-family: Arial, "Segoe UI", Tahoma, sans-serif; font-size: 10pt; }
.page { direction: rtl; padding: 8mm; }
.lang-fr .page { direction: ltr; }
.hdr { text-align: center; font-weight: 700; line-height: 1.35; margin-bottom: 10px; }
.hdr .wilaya { text-decoration: underline; }
h1 { font-size: 14pt; text-align: center; }
.box { border: 1px solid #000; padding: 8px 12px; margin: 6px 0; }
.row { display: flex; justify-content: space-between; gap: 12px; margin: 6px 0; }
.row.tot { font-weight: 700; font-size: 12pt; margin-top: 14px; }
.stamps { margin-top: 20px; text-align: center; font-weight: 700; border: 2px dashed #333; padding: 12px; }
.hint { font-size: 8pt; color: #444; margin-top: 10px; }
${AMOUNT_WORDS_CSS}
</style>
</head>
<body>
${printPaperHintHtml(locale, 'a4-portrait')}
<section class="page">
  <header class="hdr">
    <div>${esc(republic)}</div>
    <div>${esc(ministry)}</div>
    <div>${esc(office)}</div>
    <div class="wilaya">${esc(place)}</div>
  </header>
  <h1>${esc(title)}</h1>
  <div class="box">
    <div class="row"><span>${esc(L.period)}</span><strong>${esc(period)}</strong></div>
    <div class="row"><span>${esc(L.ord)}</span><strong>${esc(doc.ordonnateurCode)}</strong></div>
    <div class="row"><span>${esc(L.head)}</span><strong>${doc.headcount}</strong></div>
    <div class="row"><span>${esc(L.base)}</span><strong>${esc(fmtDa(doc.totalBase))}</strong></div>
    <div class="row"><span>${esc(L.ss)}</span><strong>${esc(fmtDa(doc.totalSs))}</strong></div>
    <div class="row tot"><span>${esc(L.irg)}</span><strong>${esc(fmtDa(doc.totalIrg))}</strong></div>
    ${amountWordsLineHtml(fr ? 'Arrêté à' : 'وقف على', words, fr ? 'fr' : 'ar', esc)}
  </div>
  <div class="stamps">${esc(L.stamps)}</div>
  <p class="hint">${esc(L.hint)}</p>
  <div>${esc(doc.printDate)}</div>
</section>
</body>
</html>`;
}
