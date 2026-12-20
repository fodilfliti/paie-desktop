/**
 * HTML for Bancaire Aff.S 2 avis (QReport085NVVVV) — A4 portrait, one slip/page.
 */
import type { SettlementAffSBancaireDocument } from './settlementAffSBancaire';
import { settlementAffSBancaireLabels } from './settlementAffSBancaire';
import type { DocumentLocale } from './decompteHtml';
import { pageGeometryCss, printPaperHintHtml } from '../print/pageGeometry';
import { payrollMonthNameAr, payrollMonthNameFr } from './payrollMonthNames';
import { AMOUNT_WORDS_CSS, amountWordsLineHtml } from './amountWordsLine';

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

function docPageHtml(
  doc: SettlementAffSBancaireDocument,
  locale: DocumentLocale,
  pageBreak: boolean,
): string {
  const fr = locale === 'fr';
  const L = settlementAffSBancaireLabels(locale);
  const republic = fr ? doc.org.republic_fr : doc.org.republic_ar;
  const ministry = fr ? doc.org.ministry_fr : doc.org.ministry_ar;
  const office = fr ? doc.org.office_fr : doc.org.office_ar;
  const place = fr ? doc.org.place_fr : doc.org.place_ar;
  const mode = fr ? doc.paymentMode_fr : doc.paymentMode_ar;
  const employees = fr ? doc.employeesLabel_fr : doc.employeesLabel_ar;
  const words = fr ? doc.amountInWords_fr : doc.amountInWords_ar;
  const period = `${locale === 'fr' ? payrollMonthNameFr(doc.month) : payrollMonthNameAr(doc.month)} ${doc.year}`;
  const lastName = doc.lastName || doc.fullName;
  const firstName = doc.firstName;

  return `<section class="page${pageBreak ? ' break' : ''}">
  <header class="hdr">
    <div>${esc(republic)}</div>
    <div>${esc(ministry)}</div>
    <div>${esc(office)}</div>
    <div class="wilaya">${esc(place)}</div>
  </header>
  <h1>${esc(L.title)}</h1>
  <div class="sub">${esc(L.subtitle)}</div>
  <div class="ordre">${esc(L.ordre)}</div>
  <div class="meta">
    <div><span class="lab">${esc(L.period)}</span> <strong>${esc(period)}</strong></div>
    <div><strong>${esc(mode)}</strong></div>
    <div><strong>${esc(employees)}</strong></div>
    <div><span class="lab">${esc(L.bordereau)}</span> <strong>${esc(doc.bordereau)}</strong></div>
    <div><strong>${esc(doc.ordonnateurCode)}</strong></div>
    <div>${esc(doc.printDate)}</div>
  </div>
  <table class="slip">
    <tr><th>${esc(L.matricule)}</th><td class="mono">${esc(doc.matricule)}</td></tr>
    <tr><th>${esc(L.lastName)}</th><td>${esc(lastName)}</td></tr>
    <tr><th>${esc(L.firstName)}</th><td>${esc(firstName)}</td></tr>
    <tr><th>${esc(L.account)}</th><td class="mono">${esc(doc.account)}</td></tr>
    <tr><th>${esc(L.grade)}</th><td>${esc(doc.gradeLabel)}</td></tr>
    <tr><th>${esc(L.cnas)}</th><td class="mono">${esc(doc.cnasNumber)}</td></tr>
    <tr class="net"><th>${esc(L.net)}</th><td class="mono strong">${esc(fmtDa(doc.net))}</td></tr>
  </table>
  ${amountWordsLineHtml(
    locale === 'fr' ? 'Arrêté à' : ': يحدد المبلغ ب',
    words,
    fr ? 'fr' : 'ar',
    esc,
  )}
  <footer class="foot">
    <div class="stamp" aria-hidden="true"></div>
  </footer>
</section>`;
}

export function buildSettlementAffSBancaireHtml(
  docs: SettlementAffSBancaireDocument | SettlementAffSBancaireDocument[],
  locale: DocumentLocale = 'ar',
): string {
  const list = Array.isArray(docs) ? docs : [docs];
  const dir = locale === 'ar' ? 'rtl' : 'ltr';
  const pages = list.map((d, i) => docPageHtml(d, locale, i > 0)).join('\n');
  return `<!DOCTYPE html>
<html lang="${locale}" dir="${dir}">
<head>
<meta charset="utf-8"/>
<title>${locale === 'fr' ? 'Bancaire Aff.S 2' : 'إشعار بنكي Aff.S 2'}</title>
<style>
${pageGeometryCss('a4-portrait')}
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: "Times New Roman", "Noto Naskh Arabic", serif;
  font-size: 11pt;
  color: #111;
}
.page { padding: 4mm 6mm; max-width: 180mm; margin: 0 auto; }
.page.break { page-break-before: always; }
.hdr { margin-bottom: 4mm; line-height: 1.35; }
.wilaya { font-weight: 700; margin-top: 1mm; }
h1 { margin: 2mm 0 1mm; font-size: 16pt; text-align: center; }
.sub, .ordre { text-align: center; margin-bottom: 2mm; }
.ordre { font-weight: 700; font-size: 12pt; }
.meta {
  display: flex; flex-wrap: wrap; gap: 2mm 8mm;
  border: 1px solid #333; padding: 2mm 3mm; margin-bottom: 4mm; font-size: 10pt;
}
.meta .lab { color: #444; margin-inline-end: 2mm; }
table.slip { width: 100%; border-collapse: collapse; margin-bottom: 4mm; }
table.slip th, table.slip td {
  border: 1px solid #333; padding: 2mm 3mm; text-align: start; vertical-align: middle;
}
table.slip th { width: 38%; background: #f3f3f3; font-weight: 700; }
.mono { font-family: "Courier New", monospace; }
.strong { font-weight: 700; }
tr.net td, tr.net th { font-size: 12pt; }
.foot { margin-top: 8mm; }
.foot .stamp { min-width: 45mm; min-height: 22mm; margin-inline-start: auto; }
${AMOUNT_WORDS_CSS}
</style>
</head>
<body>
${pages}
</body>
</html>`;
}
