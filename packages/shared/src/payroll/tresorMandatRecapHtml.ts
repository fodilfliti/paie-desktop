/**
 * R2 HTML — Mandat récap Trésorerie (wide continuous / A3 landscape hint).
 */
import type { TresorRecapDocument } from './tresorMandatRecap';
import { formatTresorProgramCodes } from '../config/tresorSettings';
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

function labels(locale: DocumentLocale) {
  if (locale === 'fr') {
    return {
      title: 'Mandat de paiement — récapitulatif Trésorerie',
      mandatNo: 'N° mandat',
      mandatDate: 'Date mandat',
      printDate: 'Date impression',
      ordonnateur: 'Code ordonnateur',
      treasurer: 'Trésorier',
      compte: 'Compte Trésor',
      rit: 'RIT',
      nif: 'NIF',
      program: 'Codes programme',
      paymentMode: 'Mode de paiement',
      subject: 'Objet',
      beneficiaries: 'Bénéficiaires',
      articles: 'Articles budgétaires',
      salary: 'Salaires',
      indemnity: 'Indemnités',
      family: 'Allocations familiales',
      gross: 'Montant brut',
      retenues: 'Retenues',
      ssEmp: 'SS salarié',
      ssPat: 'SS patronal',
      irg: 'IRG',
      cos: 'Œuvre sociale',
      mutuelle: 'Mutuelle',
      other: 'Autres',
      totalRet: 'Total retenues',
      net: 'Net à payer',
      netCcp: 'Net CCP',
      netTresor: 'Net Trésor',
      netBanks: 'Net banques',
      stamps: 'EMISSION → LIQUIDATION → PAYÉ',
      continuousHint:
        'Papier continu Trésor (plus large que A4) — choisir format large / A3 paysage à l’impression.',
    };
  }
  return {
    title: 'حوالة الدفع — ملخص الخزينة',
    mandatNo: 'رقم الحوالة',
    mandatDate: 'تاريخ الحوالة',
    printDate: 'تاريخ الطباعة',
    ordonnateur: 'رمز الآمر بالصرف',
    treasurer: 'أمين الخزينة',
    compte: 'حساب الخزينة',
    rit: 'RIT',
    nif: 'NIF',
    program: 'رموز البرنامج',
    paymentMode: 'طريقة الدفع',
    subject: 'الموضوع',
    beneficiaries: 'عدد المستفيدين',
    articles: 'بنود الميزانية',
    salary: 'أجور',
    indemnity: 'تعويضات',
    family: 'منح عائلية',
    gross: 'المبلغ الخام',
    retenues: 'الاقتطاعات',
    ssEmp: 'ضمان اجتماعي (أجير)',
    ssPat: 'حصة رب العمل',
    irg: 'ضريبة على الدخل',
    cos: 'أعمال اجتماعية',
    mutuelle: 'تعاضدية',
    other: 'اقتطاعات أخرى',
    totalRet: 'مجموع الاقتطاعات',
    net: 'الصافي للدفع',
    netCcp: 'صافي CCP',
    netTresor: 'صافي الخزينة',
    netBanks: 'صافي البنوك',
    stamps: 'إصدار ← تصفية ← مدفوع',
    continuousHint:
      'ورق مستمر للخزينة (أعرض من A4) — اختر ورقاً عريضاً / A3 أفقي عند الطباعة.',
  };
}

function docPageHtml(
  doc: TresorRecapDocument,
  locale: DocumentLocale,
  pageBreak: boolean,
): string {
  const fr = locale === 'fr';
  const L = labels(locale);
  const m = doc.meta;
  const republic = fr ? doc.org.republic_fr : doc.org.republic_ar;
  const ministry = fr ? doc.org.ministry_fr : doc.org.ministry_ar;
  const office = fr ? doc.org.office_fr : doc.org.office_ar;
  const place = fr ? doc.org.place_fr : doc.org.place_ar;
  const treasurer = fr ? m.treasurer_fr : m.treasurer_ar;
  const subject = fr ? doc.subject_fr : doc.subject_ar;
  const words = fr ? doc.amountInWords_fr : doc.amountInWords_ar;
  const program = formatTresorProgramCodes(m);

  const row = (lab: string, art: string, amt: number) =>
    `<tr><td>${esc(lab)}</td><td class="art">${esc(art)}</td><td class="num">${esc(fmtDa(amt))}</td></tr>`;

  return `<section class="page${pageBreak ? ' break' : ''}">
  <header class="hdr">
    <div class="org">
      <div>${esc(republic)}</div>
      <div>${esc(ministry)}</div>
      <div>${esc(office)}</div>
      <div class="wilaya">${esc(place)}</div>
    </div>
    <div class="title">${esc(L.title)}</div>
  </header>

  <div class="meta">
    <div class="box"><span class="lab">${esc(L.mandatNo)}</span><br/><strong>${esc(doc.mandatNo)}</strong></div>
    <div class="box"><span class="lab">${esc(L.mandatDate)}</span><br/><strong>${esc(doc.mandatDate)}</strong></div>
    <div class="box"><span class="lab">${esc(L.printDate)}</span><br/><strong>${esc(doc.printDate)}</strong></div>
    <div class="box"><span class="lab">${esc(L.ordonnateur)}</span><br/><strong>${esc(m.ordonnateur_code)}</strong></div>
    <div class="box"><span class="lab">${esc(L.paymentMode)}</span><br/><strong>${esc(doc.paymentMode)}</strong></div>
    <div class="box"><span class="lab">${esc(L.beneficiaries)}</span><br/><strong>${doc.beneficiaryCount}</strong></div>
    <div class="box wide"><span class="lab">${esc(L.treasurer)}</span><br/><strong>${esc(treasurer)}</strong></div>
    <div class="box"><span class="lab">${esc(L.compte)}</span><br/><strong>${esc(m.compte_tresor)}</strong></div>
    <div class="box"><span class="lab">${esc(L.rit)}</span><br/><strong>${esc(m.rit)}</strong></div>
    <div class="box"><span class="lab">${esc(L.nif)}</span><br/><strong>${esc(m.nif || '—')}</strong></div>
    <div class="box"><span class="lab">${esc(L.program)}</span><br/><strong>${esc(program)}</strong></div>
    <div class="box wide2"><span class="lab">${esc(L.subject)}</span><br/><strong>${esc(subject)}</strong></div>
  </div>

  <div class="cols">
    <div class="col">
      <h2>${esc(L.articles)}</h2>
      <table class="body">
        <thead><tr><th></th><th>${esc(fr ? 'Article' : 'البند')}</th><th>${esc(fr ? 'Montant' : 'المبلغ')}</th></tr></thead>
        <tbody>
          ${row(L.salary, m.article_salary, doc.articleSalary)}
          ${row(L.indemnity, m.article_indemnity, doc.articleIndemnity)}
          ${row(L.family, m.article_family, doc.articleFamily)}
          <tr class="tot"><td colspan="2">${esc(L.gross)}</td><td class="num">${esc(fmtDa(doc.gross))}</td></tr>
        </tbody>
      </table>
    </div>
    <div class="col">
      <h2>${esc(L.retenues)}</h2>
      <table class="body">
        <tbody>
          <tr><td>${esc(L.ssEmp)}</td><td class="num">${esc(fmtDa(doc.ssEmployee))}</td></tr>
          <tr><td>${esc(L.ssPat)}</td><td class="num">${esc(fmtDa(doc.ssEmployer))}</td></tr>
          <tr><td>${esc(L.irg)}</td><td class="num">${esc(fmtDa(doc.irg))}</td></tr>
          <tr><td>${esc(L.cos)}</td><td class="num">${esc(fmtDa(doc.oeuvreSocial))}</td></tr>
          <tr><td>${esc(L.mutuelle)}</td><td class="num">${esc(fmtDa(doc.mutuelle))}</td></tr>
          <tr><td>${esc(L.other)}</td><td class="num">${esc(fmtDa(doc.otherDed))}</td></tr>
          <tr class="tot"><td>${esc(L.totalRet)}</td><td class="num">${esc(fmtDa(doc.totalRetenues))}</td></tr>
        </tbody>
      </table>
    </div>
  </div>

  <table class="body net">
    <tbody>
      <tr class="tot"><td>${esc(L.net)}</td><td class="num">${esc(fmtDa(doc.net))}</td></tr>
      <tr><td>${esc(L.netCcp)}</td><td class="num">${esc(fmtDa(doc.netCcp))}</td></tr>
      <tr><td>${esc(L.netTresor)}</td><td class="num">${esc(fmtDa(doc.netTresor))}</td></tr>
      <tr><td>${esc(L.netBanks)}</td><td class="num">${esc(fmtDa(doc.netBanks))}</td></tr>
    </tbody>
  </table>

  ${amountWordsLineHtml(fr ? 'Arrêté à la somme de' : 'وقف على مبلغ', words, fr ? 'fr' : 'ar', esc)}

  <div class="stamps">${esc(L.stamps)}</div>
  <p class="hint">${esc(L.continuousHint)}</p>
</section>`;
}

const CSS = `
${pageGeometryCss('a3-landscape')}
* { box-sizing: border-box; }
body { margin: 0; font-family: Arial, "Segoe UI", Tahoma, sans-serif; font-size: 9pt; color: #000; background: #fff; }
.page { direction: rtl; padding: 4mm; }
.page.break { page-break-after: always; break-after: page; }
.lang-fr .page { direction: ltr; }
.hdr { display: grid; grid-template-columns: 1fr 1.2fr; gap: 8px; margin-bottom: 8px; }
.hdr .org { font-weight: 700; font-size: 10pt; line-height: 1.3; }
.hdr .wilaya { text-decoration: underline; }
.hdr .title { font-size: 14pt; font-weight: 700; text-align: center; align-self: center; }
.meta { display: grid; grid-template-columns: repeat(6, 1fr); gap: 0; margin-bottom: 8px; }
.meta .box { border: 1px solid #000; margin: -1px 0 0 -1px; padding: 4px; text-align: center; min-height: 32px; font-size: 8pt; }
.meta .box.wide { grid-column: span 2; }
.meta .box.wide2 { grid-column: span 3; }
.meta .lab { font-weight: 700; font-size: 7pt; }
.cols { display: grid; grid-template-columns: 1.15fr 1fr; gap: 10px; align-items: start; }
h2 { font-size: 10pt; margin: 4px 0 4px; }
table.body { width: 100%; border-collapse: collapse; margin-bottom: 6px; font-size: 8.5pt; }
table.body th, table.body td { border: 1px solid #000; padding: 3px 5px; }
table.body .num, table.body .art { text-align: center; font-variant-numeric: tabular-nums; }
table.body tr.tot { font-weight: 700; background: #f3f3f3; }
table.net { max-width: 420px; margin-top: 6px; }
.stamps { margin-top: 14px; text-align: center; font-weight: 700; letter-spacing: 0.04em; border: 2px dashed #333; padding: 10px; }
.hint { font-size: 8pt; color: #444; margin-top: 8px; }
${AMOUNT_WORDS_CSS}
`;

export function buildTresorMandatRecapHtml(
  doc: TresorRecapDocument | TresorRecapDocument[],
  locale: DocumentLocale = 'ar',
): string {
  const list = Array.isArray(doc) ? doc : [doc];
  const pages = list
    .map((d, i) => docPageHtml(d, locale, i < list.length - 1))
    .join('\n');
  const title =
    locale === 'fr' ? 'Mandat récap Trésorerie' : 'حوالة ملخص الخزينة';
  const hint = printPaperHintHtml(locale, 'a3-landscape');
  return `<!DOCTYPE html>
<html lang="${locale}" class="${locale === 'fr' ? 'lang-fr' : 'lang-ar'}">
<head>
<meta charset="utf-8"/>
<title>${esc(title)}</title>
<style>${CSS}</style>
</head>
<body>
${hint}
${pages}
</body>
</html>`;
}
