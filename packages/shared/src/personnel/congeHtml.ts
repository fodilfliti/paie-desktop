/**
 * HTML for r_conge / r_conge_ext.
 */
import type { CongeDocument } from './conge';
import { congeLabels } from './conge';
import type { DocumentLocale } from '../payroll/decompteHtml';
import { pageGeometryCss, printPaperHintHtml } from '../print/pageGeometry';

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildCongeHtml(
  doc: CongeDocument,
  locale: DocumentLocale = 'ar',
): string {
  const fr = locale === 'fr';
  const L = congeLabels(locale);
  const f = doc.fields;
  const republic = fr ? doc.org.republic_fr : doc.org.republic_ar;
  const ministry = fr ? doc.org.ministry_fr : doc.org.ministry_ar;
  const office = fr ? doc.org.office_fr : doc.org.office_ar;
  const place = fr ? doc.org.place_fr : doc.org.place_ar;
  const dir = fr ? 'ltr' : 'rtl';
  const refLine = `${L.refPrefix} ${esc(f.certNo)} ${L.refSuffix} ${f.certYear}/`;

  const rows: [string, string][] = [
    [L.fullName, f.fullName],
    [L.grade, f.gradeLabel],
    [L.service, f.serviceLabel],
    [L.leaveType, f.leaveType],
    [L.nature, f.nature],
    [L.interim, f.interim],
    [L.duration, `${f.daysTaken} ${L.daysUnit}`],
    [L.from, f.dateFrom],
    [L.to, f.dateTo],
    [L.total, String(f.totalDays)],
    [L.taken, String(f.daysTaken)],
    [L.remaining, String(f.daysRemaining)],
    [L.debt, String(f.debtYears)],
  ];
  if (doc.abroad && f.addressAbroad) {
    rows.push([L.address, f.addressAbroad]);
  }

  const body = rows
    .map(([lab, val]) => `<tr><th>${esc(lab)}</th><td>${esc(val || '—')}</td></tr>`)
    .join('\n');

  return `<!DOCTYPE html>
<html lang="${locale}" dir="${dir}">
<head>
<meta charset="utf-8"/>
<title>${esc(L.title)}</title>
<style>
${pageGeometryCss('a4-portrait')}
* { box-sizing: border-box; }
body { margin: 0; font-family: Arial, "Noto Naskh Arabic", sans-serif; font-size: 11pt; color: #111; }
.hdr { text-align: center; margin-bottom: 4mm; }
.hdr .rep { font-size: 16pt; font-weight: 700; }
.hdr .org { font-size: 12pt; font-weight: 700; margin-top: 2mm; white-space: pre-line; }
.ref { margin: 4mm 0; font-weight: 700; }
.hdr .title { font-size: 16pt; font-weight: 800; margin-top: 4mm; text-decoration: underline; }
.ok { text-align: center; font-weight: 700; margin: 3mm 0; }
table { width: 100%; border-collapse: collapse; margin-top: 2mm; }
th, td { border: 1px solid #333; padding: 2mm 3mm; }
th { width: 36%; background: #f5f5f5; font-weight: 700; text-align: ${fr ? 'left' : 'right'}; }
.hrbox { margin-top: 8mm; border: 1px solid #333; min-height: 22mm; padding: 2mm; font-weight: 700; }
.sign { margin-top: 12mm; text-align: ${fr ? 'right' : 'left'}; font-weight: 700; white-space: pre-line; }
</style>
</head>
<body>
  <header class="hdr">
    <div class="rep">${esc(republic)}</div>
    <div class="org">${esc(ministry)}\n${esc(office)}\n${esc(place)}</div>
    <div class="ref">${refLine}</div>
    <div class="title">${esc(L.title)}</div>
  </header>
  <div class="ok">${esc(L.accepted)}</div>
  <table>${body}</table>
  <div class="hrbox">${esc(L.hrBox)}</div>
  <div class="sign">${esc(L.placeLe)} : ${esc(doc.printDate)}\n${esc(L.director)}</div>
</body>
</html>`;
}
