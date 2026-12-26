/**
 * HTML/CSS for تفصيل الحساب matching r_decompte_*.fr3 (paie_new).
 * Tuned to fit a single A4 page; monthly period (not bi-monthly «شهرين»).
 */
import type { DecompteDocument } from './decompte';
import { FR3_ADM, fr3CatalogForVariant } from './decompteFr3';
import { normalizeAmountWordsLabel } from './amountWordsLine';
import { printMaritalLabel } from './printIdentity';
import { pageGeometryCss, printPaperHintHtml } from '../print/pageGeometry';

export type DocumentLocale = 'ar' | 'fr';

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtDa(n: number): string {
  if (!Number.isFinite(n)) return '';
  return n.toLocaleString('fr-DZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function cellAmt(n: number | undefined): string {
  if (n == null || !Number.isFinite(n)) return '';
  return esc(fmtDa(n));
}

/** French UI strings (no *_fr.fr3 in paie_new — Arabic form is source of truth). */
function frLabels() {
  return {
    title: 'Détail du compte',
    due: 'À percevoir :',
    received: 'Perçu :',
    duration: 'Période',
    oneMonth: '1 mois',
    colGross: 'Montant brut',
    colDeduction: 'Retenue',
    placeIn: 'Tlemcen, le',
    director: 'Le Directeur',
    stoppedAt: 'Arrêté la présente à la somme de : ',
    wagesOf: 'Rémunération de M./Mme ',
    marital: 'Situation familiale',
    grade: 'Grade actuel',
    catNew: 'Classement nouveau',
    catOld: 'Classement ancien',
    indexPoints: 'Indice',
    function: 'Fonction',
    category: 'Catégorie',
    officeSecondary: 'Ordonnateur secondaire',
  };
}

function docPageHtml(doc: DecompteDocument, locale: DocumentLocale, pageBreak: boolean): string {
  const fr = locale === 'fr';
  const cat = fr3CatalogForVariant(doc.variant);
  const F = fr ? frLabels() : null;
  const due = F?.due ?? cat.due;
  const received = F?.received ?? cat.received;
  const period = fr ? doc.periodLabel_fr : doc.periodLabel_ar;

  // Skip zero allocation extras that are not on the fr3 body (keeps 1 page).
  const lines = doc.lines.filter((l) => {
    if (l.section === 'allocations') {
      return (l.amount ?? 0) !== 0 || (l.received ?? 0) !== 0;
    }
    return true;
  });

  const bodyRows = lines
    .map((l) => {
      const label = fr ? l.label_fr : l.label_ar;
      if (l.kind === 'pair') {
        const isDed = l.section === 'deductions';
        const dueG = isDed ? '' : cellAmt(l.amount);
        const recG = isDed ? '' : cellAmt(l.received ?? l.amount);
        const dueD = isDed ? cellAmt(l.deduction) : '';
        const recD = isDed ? cellAmt(l.deductionReceived ?? l.deduction) : '';
        return `<tr class="item-title"><td class="lab">${esc(label)}</td><td class="num"></td><td class="num"></td></tr>
<tr class="sub"><td class="lab sublab">${esc(due)}</td><td class="num">${dueG}</td><td class="num">${dueD}</td></tr>
<tr class="sub last"><td class="lab sublab">${esc(received)}</td><td class="num">${recG}</td><td class="num">${recD}</td></tr>`;
      }
      if (l.kind === 'net') {
        return `<tr class="net-row"><td class="lab">${esc(label)}</td><td class="num">${cellAmt(l.amount)}</td><td class="num"></td></tr>`;
      }
      return `<tr class="tot-row"><td class="lab">${esc(label)}</td><td class="num">${cellAmt(l.amount)}</td><td class="num">${cellAmt(l.deduction)}</td></tr>`;
    })
    .join('\n');

  const emp = doc.employee;
  const wagesOf = F?.wagesOf ?? cat.wagesOf;
  const marital = F?.marital ?? cat.marital;
  const grade = F?.grade ?? cat.grade;
  const catNew = F?.catNew ?? cat.catNew;
  const catOld = F?.catOld ?? cat.catOld;
  const indexPts = F?.indexPoints ?? cat.indexPoints;
  const func = F?.function ?? cat.function;
  const category = F?.category ?? cat.category;
  const duration = F?.duration ?? cat.duration;
  const oneMonth = F?.oneMonth ?? 'شهر';
  const colGross = F?.colGross ?? cat.colGross;
  const colDed = F?.colDeduction ?? cat.colDeduction;
  const director = F?.director ?? cat.director;
  const stoppedAt = F?.stoppedAt ?? cat.stoppedAt;

  const republic = fr ? doc.org.republic_fr : doc.org.republic_ar;
  const ministry = fr ? doc.org.ministry_fr : doc.org.ministry_ar;
  const direction = fr ? doc.org.direction_fr : doc.org.direction_ar;
  const office = fr ? doc.org.office_fr : doc.org.office_ar;
  const office2 = fr ? doc.org.office_secondary_fr : doc.org.office_secondary_ar;
  const title = fr ? (F?.title ?? doc.title_fr) : doc.title_ar;
  const placeLabel = fr
    ? `${doc.org.place_fr}, le`
    : `: ${doc.org.place_ar} في`;

  const dash = (v: string | number | null | undefined) =>
    v === null || v === undefined || v === '' ? '' : esc(String(v));

  return `<section class="page${pageBreak ? ' break' : ''}">
  <header class="hdr">
    <div class="rep">${esc(republic)}</div>
    <div class="min">${esc(ministry)}</div>
    <div class="dir">${esc(direction)}</div>
    <div class="off">${esc(office)}${office2 ? `<br/>${esc(office2)}` : ''}</div>
  </header>
  <h1 class="title">${esc(title)}</h1>

  <table class="emp">
    <tr>
      <td class="el">${esc(wagesOf)}</td>
      <td class="ev name">${dash(emp.fullName)}</td>
      <td class="el">${esc(marital)}</td>
      <td class="ev">${dash(printMaritalLabel(emp.maritalStatus, locale))}</td>
    </tr>
    <tr>
      <td class="el">${esc(grade)}</td>
      <td class="ev">${dash(emp.gradeLabel)}</td>
      <td class="el">${esc(func)}</td>
      <td class="ev">${dash(emp.functionLabel)}</td>
    </tr>
    <tr>
      <td class="el">${esc(catNew)}</td>
      <td class="ev"><span class="sm">${esc(category)}</span> <span dir="ltr">${dash(emp.categoryNo)}</span></td>
      <td class="el">${esc(indexPts)}</td>
      <td class="ev"><span dir="ltr">${dash(emp.indexPoints)}</span></td>
    </tr>
    <tr>
      <td class="el">${esc(catOld)}</td>
      <td class="ev"><span class="sm">${esc(category)}</span> <span dir="ltr">${dash(emp.categoryOld)}</span></td>
      <td class="el">${esc(indexPts)}</td>
      <td class="ev"><span dir="ltr">${dash(emp.indexPointsOld)}</span></td>
    </tr>
  </table>

  <table class="colhead">
    <tr>
      <td class="ch-lab"><b>${esc(duration)}</b> ${esc(oneMonth)}</td>
      <td class="ch-g"><b>${esc(colGross)}</b></td>
      <td class="ch-d"><b>${esc(colDed)}</b></td>
    </tr>
  </table>
  <div class="period-line"><b>${esc(duration)}</b> : ${esc(period)}</div>

  <table class="grid">
    <colgroup>
      <col class="c-lab" />
      <col class="c-g" />
      <col class="c-d" />
    </colgroup>
    <tbody>${bodyRows}</tbody>
  </table>

  <div class="stopped" dir="${fr ? 'ltr' : 'rtl'}">
    <span class="st-lab">${esc(normalizeAmountWordsLabel(stoppedAt, fr ? 'fr' : 'ar'))}</span>
    <span class="somme">${esc(fmtDa(doc.net) || '—')}</span>
  </div>
  <footer class="foot">
    <div class="place">${esc(placeLabel)} ....../....../${doc.year}</div>
    <div class="dir-sign">${esc(director)}</div>
  </footer>
</section>`;
}

const PRINT_CSS = `
${pageGeometryCss('a4-portrait')}
* { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  color: #000;
  background: #fff;
  font-family: Arial, Helvetica, sans-serif;
  font-size: 8pt;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
.page {
  max-width: none;
}
.page.break { page-break-before: always; break-before: page; }

.hdr { text-align: center; margin: 0 0 1.5mm; line-height: 1.2; }
.hdr .rep { font-size: calc(12pt + 4px); font-weight: 700; }
.hdr .min, .hdr .dir, .hdr .off { font-size: 8.5pt; font-weight: 700; margin-top: 0.5mm; }

.title {
  text-align: center;
  font-size: 18pt;
  font-weight: 700;
  margin: 2mm 0 2.5mm;
  line-height: 1.1;
  letter-spacing: 0.4px;
}

table.emp {
  width: 100%;
  border-collapse: collapse;
  font-size: 8pt;
  font-weight: 700;
  margin-bottom: 1.5mm;
}
table.emp td { padding: 0.7mm 1.2mm; vertical-align: bottom; }
table.emp .el { white-space: nowrap; width: 1%; }
table.emp .ev {
  border-bottom: 1px solid #222;
  min-width: 20mm;
  padding-bottom: 0.4mm;
}
table.emp .ev.name { min-width: 38mm; }
table.emp .sm { font-size: 7.5pt; font-weight: 700; }

html[dir="rtl"] table.emp .el { text-align: right; }
html[dir="rtl"] table.emp .ev { text-align: right; }
html[dir="ltr"] table.emp .el { text-align: left; }
html[dir="ltr"] table.emp .ev { text-align: left; }

table.colhead {
  width: 100%;
  border-collapse: collapse;
  border: 1px solid #000;
  font-size: 9pt;
  font-weight: 700;
  margin-top: 1mm;
}
table.colhead td { border: 1px solid #000; padding: 1.2mm 1.5mm; text-align: center; }
table.colhead .ch-lab { width: auto; text-align: right; }
html[dir="ltr"] table.colhead .ch-lab { text-align: left; }
table.colhead .ch-g, table.colhead .ch-d { width: 28mm; }

.period-line {
  font-size: 9pt;
  font-weight: 700;
  text-align: center;
  margin: 1.2mm 0;
}

table.grid {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
  border: 1px solid #000;
}
table.grid col.c-g, table.grid col.c-d { width: 28mm; }
table.grid td {
  border-left: 1px solid #222;
  border-right: 1px solid #222;
  padding: 0.45mm 1.2mm;
  vertical-align: middle;
  font-size: 8pt;
  font-weight: 700;
  line-height: 1.2;
  height: auto;
}
table.grid tr.item-title td {
  border-top: 1px solid #222;
  border-bottom: none;
  padding-top: 0.7mm;
  font-size: 8pt;
}
table.grid tr.sub td { border-top: none; border-bottom: none; padding-top: 0.35mm; padding-bottom: 0.35mm; }
table.grid tr.sub.last td { border-bottom: none; padding-bottom: 0.55mm; }
table.grid tr.tot-row td,
table.grid tr.net-row td {
  border-top: 1px solid #222;
  border-bottom: 1px solid #222;
  background: #f3f3f3;
  padding: 0.8mm 1.2mm;
  font-size: 8.5pt;
}
td.lab { text-align: right; }
html[dir="ltr"] td.lab { text-align: left; }
td.sublab { padding-inline-start: 4mm; }
td.num {
  text-align: center;
  font-variant-numeric: tabular-nums;
  font-family: Arial, monospace;
  font-size: 8pt;
  white-space: nowrap;
}

.stopped {
  display: flex;
  flex-direction: row;
  align-items: flex-end;
  gap: 2.5mm;
  margin-top: 2.5mm;
  font-size: 8.5pt;
  font-weight: 700;
  border: 1px solid #000;
  padding: 1.4mm 2mm;
}
.st-lab { flex-shrink: 0; white-space: nowrap; }
.somme {
  flex: 1;
  border-bottom: 1px solid #333;
  min-height: 4mm;
  text-align: start;
  padding: 0 1.2mm;
  font-size: 9.5pt;
}

.foot {
  margin-top: 5mm;
  display: flex;
  justify-content: space-between;
  font-size: 10pt;
  font-weight: 700;
}

@media print {
  html, body { width: 100%; }
  .page { max-width: none; }
}
`;

export function buildDecompteHtml(
  docs: DecompteDocument | DecompteDocument[],
  locale: DocumentLocale = 'ar',
): string {
  const list = Array.isArray(docs) ? docs : [docs];
  const fr = locale === 'fr';
  const title = fr ? 'Détail du compte' : FR3_ADM.title;
  const pages = list.map((d, i) => docPageHtml(d, locale, i > 0)).join('\n');

  return `<!DOCTYPE html>
<html lang="${fr ? 'fr' : 'ar'}" dir="${fr ? 'ltr' : 'rtl'}">
<head>
  <meta charset="utf-8" />
  <title>${esc(title)}</title>
  <style>${PRINT_CSS}</style>
</head>
<body>
${printPaperHintHtml(locale, 'a4-portrait')}
${pages}
</body>
</html>`;
}
