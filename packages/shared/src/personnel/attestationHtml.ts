/**
 * HTML for r_travail / r_travail_fr — A4 portrait attestation.
 */
import type { AttestationDocument } from './attestation';
import { attestationLabels } from './attestation';
import type { DocumentLocale } from '../payroll/decompteHtml';
import { pageGeometryCss, printPaperHintHtml } from '../print/pageGeometry';

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildAttestationHtml(
  doc: AttestationDocument,
  locale: DocumentLocale = 'ar',
): string {
  const fr = locale === 'fr';
  const L = attestationLabels(locale);
  const republic = fr ? doc.org.republic_fr : doc.org.republic_ar;
  const ministry = fr ? doc.org.ministry_fr : doc.org.ministry_ar;
  const office = fr ? doc.org.office_fr : doc.org.office_ar;
  const place = fr ? doc.org.place_fr : doc.org.place_ar;
  const dir = fr ? 'ltr' : 'rtl';

  const orgBlock = [ministry, office, place].filter(Boolean).join('\n');
  const refLine = `${L.refPrefix} ${esc(doc.attestationNo)} ${L.refSuffix} ${doc.attestationYear}/`;

  return `<!DOCTYPE html>
<html lang="${locale}" dir="${dir}">
<head>
<meta charset="utf-8"/>
<title>${esc(L.title)}</title>
<style>
${pageGeometryCss('a4-portrait')}
* { box-sizing: border-box; }
body { margin: 0; font-family: Arial, "Noto Naskh Arabic", sans-serif; font-size: 12pt; color: #111; line-height: 1.45; }
.hdr { text-align: center; margin-bottom: 6mm; }
.hdr .rep { font-size: 16pt; font-weight: 700; }
.hdr .org { font-size: 12pt; font-weight: 700; margin-top: 2mm; white-space: pre-line; }
.ref { margin: 6mm 0 4mm; font-weight: 700; font-size: 12pt; }
.title { text-align: center; font-size: 22pt; font-weight: 800; text-decoration: underline; margin: 8mm 0 10mm; }
.intro { margin-bottom: 5mm; font-weight: 700; }
.row { display: flex; gap: 3mm; margin: 3.5mm 0; align-items: baseline; flex-wrap: wrap; }
.row .lab { font-weight: 700; min-width: 28mm; }
.row .val { font-weight: 700; }
.closing { margin-top: 10mm; text-align: center; font-weight: 700; }
.sign { margin-top: 18mm; text-align: ${fr ? 'right' : 'left'}; font-weight: 700; white-space: pre-line; }
</style>
</head>
<body>
  <header class="hdr">
    <div class="rep">${esc(republic)}</div>
    <div class="org">${esc(orgBlock)}</div>
  </header>
  <div class="ref">${refLine}</div>
  <div class="title">${esc(L.title)}</div>
  <p class="intro">${esc(L.weCertify)}</p>
  <div class="row"><span class="lab">${fr ? '' : ''}</span><span class="val">${esc(doc.fullName)}</span></div>
  <div class="row">
    <span class="lab">${esc(L.bornOn)}</span>
    <span class="val">${esc(doc.birthDate)}</span>
    <span class="lab">${esc(L.bornAt)}</span>
    <span class="val">${esc(doc.birthPlace || '—')}</span>
  </div>
  <div class="row"><span class="lab">${esc(L.worksAt)}</span></div>
  <div class="row"><span class="lab">${esc(L.grade)}</span><span class="val">${esc(doc.gradeLabel)}</span></div>
  <div class="row">
    <span class="lab">${esc(L.since)}</span>
    <span class="val">${esc(doc.hireDate)}</span>
    <span class="lab">${esc(L.untilToday)}</span>
  </div>
  <p class="closing">${esc(L.closing)}</p>
  <div class="sign">${esc(L.placeLe)} : ${esc(doc.printDate)}\n${esc(L.director)}</div>
</body>
</html>`;
}
