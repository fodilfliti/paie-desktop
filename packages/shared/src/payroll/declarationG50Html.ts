/**
 * G50A (2001) print form — HTML tables (no background image).
 */
import type { DeclarationG50Document } from './declarationG50';
import {
  G50A_RECAP,
  G50A_TABLE1_TAP,
  G50A_TABLE3_VF,
  G50A_TABLE4_IRG,
} from './declarationG50';
import type { DocumentLocale } from './decompteHtml';
import { g50FieldValue } from './declarationG50FieldValues';
import { formatG50Amount } from './declarationG50Overlay';
import { pageGeometryCss } from '../print/pageGeometry';

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function money(n: number): string {
  return esc(formatG50Amount(n));
}

function dataTableHead(): string {
  return `<tr class="g50-th">
    <th class="c-nature">Nature</th>
    <th class="c-code">Code</th>
    <th class="c-label">Opérations / catégories</th>
    <th class="c-amt">CA brut</th>
    <th class="c-amt">CA / Revenu imposable</th>
    <th class="c-taux">Taux</th>
    <th class="c-amt">Montant (D.A)</th>
  </tr>`;
}

function articleRow(
  nature: string,
  code: string,
  label: string,
  taux: string,
  base: string,
  amount: string,
): string {
  return `<tr>
    <td class="c-nature">${esc(nature)}</td>
    <td class="c-code">${esc(code)}</td>
    <td class="c-label">${esc(label)}</td>
    <td class="c-amt num"></td>
    <td class="c-amt num">${base}</td>
    <td class="c-taux">${esc(taux)}</td>
    <td class="c-amt num">${amount}</td>
  </tr>`;
}

function totalRow(base: string, amount: string): string {
  return `<tr class="g50-total">
    <td colspan="3" class="tot-label">TOTAL</td>
    <td class="c-amt num"></td>
    <td class="c-amt num">${base}</td>
    <td class="c-taux"></td>
    <td class="c-amt num">${amount}</td>
  </tr>`;
}

export function buildDeclarationG50Html(
  doc: DeclarationG50Document,
  locale: DocumentLocale = 'ar',
): string {
  const v = (id: Parameters<typeof g50FieldValue>[1]) => esc(g50FieldValue(doc, id));
  const base = money(doc.totalBase);
  const irg = money(doc.totalIrg);
  const empty = '';
  const title = locale === 'fr' ? 'G50 GN50A — IRG' : 'G50 GN50A — IRG';

  const table1Rows = G50A_TABLE1_TAP.map((r) =>
    articleRow('TAP', r.code, r.nature, r.taux, empty, empty),
  ).join('');
  const table3Rows = G50A_TABLE3_VF.map((r) =>
    articleRow('VF', r.code, r.nature, r.taux, empty, empty),
  ).join('');
  const table4Rows = G50A_TABLE4_IRG.map((r) => {
    const isIrg = 'fill' in r && r.fill === 'irg';
    const nature =
      r.code === 'E 1 L 20'
        ? 'IRG/Salaires'
        : r.code.startsWith('E 1 L')
          ? 'Autres retenues IRG'
          : 'Retenues IBS';
    return articleRow(
      nature,
      r.code,
      r.nature,
      r.taux,
      isIrg ? base : empty,
      isIrg ? irg : empty,
    );
  }).join('');

  const recapRows = G50A_RECAP.map((r) => {
    const amt = r.fill === 'irg' ? irg : empty;
    return `<tr>
      <td class="recap-line">${esc(`${r.code} - ${r.nature}`)}</td>
      <td class="recap-acct">${esc(r.compte)}</td>
      <td class="recap-amt num">${amt}</td>
    </tr>`;
  }).join('');

  return `<!DOCTYPE html>
<html lang="${locale}">
<head>
<meta charset="utf-8"/>
<title>${esc(title)}</title>
<style>
${pageGeometryCss('a4-landscape')}
* { box-sizing: border-box; }
body { margin: 0; font-family: Arial, "Segoe UI", Tahoma, sans-serif; font-size: 7pt; color: #000; background: #fff; }
.g50-page { width: 100%; max-width: 277mm; margin: 0 auto; padding: 0; background: #fff; }
.g50-table { width: 100%; border-collapse: collapse; table-layout: fixed; }
.g50-table td, .g50-table th { border: 1px solid #000; padding: 0.8px 2px; vertical-align: middle; word-wrap: break-word; overflow: hidden; line-height: 1.1; }
.g50-th th { font-weight: 700; text-align: center; font-size: 6.5pt; background: #f5f5f5; }
.g50-total td { font-weight: 700; }
.g50-gap td { border: none !important; height: 1.5mm; padding: 0; }
.g50-section-num { font-weight: 700; font-size: 11pt; text-align: center; width: 8mm; vertical-align: middle; }
.num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.c-nature { width: 11%; }
.c-code { width: 9%; text-align: center; }
.c-label { width: 34%; font-size: 6.5pt; }
.c-amt { width: 13%; }
.c-amt.num { font-size: calc(7pt + 5px); font-weight: 700; }
.c-taux { width: 8%; text-align: center; }
.hdr-admin { width: 32%; vertical-align: top; font-size: 7pt; }
.hdr-center { width: 36%; text-align: center; vertical-align: middle; }
.hdr-right { width: 32%; vertical-align: top; font-size: 6.5pt; }
.hdr-title-main { font-weight: 700; font-size: 9pt; line-height: 1.2; margin: 1mm 0; }
.hdr-title-sub { font-size: 7pt; line-height: 1.25; }
.hdr-serie { font-weight: 700; text-align: right; }
.hdr-attention { border: 1px solid #000; padding: 1mm; margin-top: 1mm; font-size: 6pt; }
.g50-hawala {
  margin-top: 1.2mm;
  border: 2px solid #000;
  padding: 1mm 2.5mm;
  text-align: center;
  font-size: 11pt;
  font-weight: 700;
  letter-spacing: 0.02em;
  background: #fff;
}
.g50-hawala .lab { font-size: 9pt; font-weight: 700; margin-inline-end: 3mm; }
.g50-hawala .num {
  font-size: 14pt;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.08em;
}
.id-label { font-size: 6.5pt; white-space: nowrap; }
.id-val { min-height: 4mm; font-size: calc(7pt + 2px); }
.id-val.ar { direction: rtl; text-align: right; }
.nif-digits { letter-spacing: normal; font-weight: 700; text-align: center; font-size: calc(7pt + 3px); }
.recap-line { width: 28%; font-size: 6.5pt; }
.recap-acct { width: 22%; font-size: 6.5pt; }
.recap-amt { width: 14%; }
.recap-amt.num { font-size: calc(7pt + 5px); font-weight: 700; }
.recap-cadre { font-size: 6pt; vertical-align: top; min-height: 8mm; }
.recap-total td { font-weight: 700; font-size: 8pt; }
.recap-total td.recap-amt.num { font-size: calc(8pt + 5px); }
@media print {
  body { background: #fff; }
  .g50-page { width: 100%; max-width: 277mm; padding: 0; }
}
</style>
</head>
<body>
<section class="g50-page">
  <table class="g50-table">
    <tr>
      <td class="hdr-admin">
        <div>DIRECTION GENERALE DES IMPOTS</div>
        <div>Wilaya de : <strong>${v('wilaya')}</strong></div>
        <div>Inspection : <strong>${v('inspection')}</strong></div>
        <div>Recette : <strong>${v('recette')}</strong></div>
        <div>Commune : <strong>${v('commune')}</strong></div>
        <div style="margin-top:1mm">${v('monthYear')}</div>
      </td>
      <td class="hdr-center">
        <div class="hdr-title-main">IMPOTS ET TAXES PERCUS AU COMPTANT<br/>OU PAR VOIE DE RETENUE A LA SOURCE</div>
        <div class="hdr-title-sub">DECLARATION TENANT LIEU DE BORDEREAU-AVIS DE VERSEMENT</div>
        <div style="margin-top:2mm;font-size:6.5pt">Série G. N° 50 A (2001)</div>
      </td>
      <td class="hdr-right">
        <div class="hdr-serie">A RAPPELER OBLIGATOIREMENT</div>
        <div class="hdr-attention">ATTENTION — déclaration à déposer à la recette des impôts dans les VINGT PREMIERS JOURS DU MOIS.</div>
      </td>
    </tr>
  </table>

  ${
    g50FieldValue(doc, 'hawalaNo')
      ? `<div class="g50-hawala"><span class="lab">رقم الحوالة / N° mandat</span><span class="num">${v('hawalaNo')}</span></div>`
      : ''
  }

  <table class="g50-table" style="margin-top:1.5mm">
    <tr>
      <td class="id-label" style="width:12%">M.</td>
      <td class="id-val ar" colspan="3">${v('taxpayer')}</td>
      <td class="id-label" style="width:14%">Identifiant fiscal</td>
      <td class="id-val nif-digits" colspan="2">${v('nifDisplay')}</td>
    </tr>
    <tr>
      <td class="id-label">Activité / Profession</td>
      <td class="id-val ar" colspan="1">${v('activity')}</td>
      <td class="id-label">Code activité</td>
      <td class="id-val" colspan="1">${v('codeActivity')}</td>
      <td class="id-label">ARTICLE D'IMPOSITION</td>
      <td class="id-val" colspan="2">${v('article')}</td>
    </tr>
    <tr>
      <td class="id-label">Adresse</td>
      <td class="id-val ar" colspan="6">${v('address')}</td>
    </tr>
    <tr>
      <td class="id-label">N° حوالة / Mandat</td>
      <td class="id-val" colspan="1"><strong>${v('hawalaNo')}</strong></td>
      <td class="id-label">Mode de paiement</td>
      <td class="id-val" colspan="1">${v('paymentMode')}</td>
      <td class="id-label">Type de personnel</td>
      <td class="id-val" colspan="2">${v('workerType')}</td>
    </tr>
  </table>

  <table class="g50-table" style="margin-top:2mm">
    <tr>
      <td class="g50-section-num" rowspan="6">1</td>
      <td colspan="6" style="font-weight:700;text-align:center">TABLE 1 — TAP (TND / TANC)</td>
    </tr>
    ${dataTableHead()}
    ${table1Rows}
    ${totalRow(empty, empty)}
  </table>

  <table class="g50-table g50-gap"><tr><td colspan="7"></td></tr></table>

  <table class="g50-table">
    <tr>
      <td class="g50-section-num" rowspan="5">3</td>
      <td colspan="6" style="font-weight:700;text-align:center">TABLE 3 — Versement forfaitaire (VF)</td>
    </tr>
    ${dataTableHead()}
    ${table3Rows}
    ${totalRow(empty, empty)}
  </table>

  <table class="g50-table g50-gap"><tr><td colspan="7"></td></tr></table>

  <table class="g50-table">
    <tr>
      <td class="g50-section-num" rowspan="8">4</td>
      <td colspan="6" style="font-weight:700;text-align:center">TABLE 4 — Retenues à la source IRG / IBS</td>
    </tr>
    ${dataTableHead()}
    ${table4Rows}
    ${totalRow(base, irg)}
  </table>

  <table class="g50-table" style="margin-top:2mm">
    <tr class="g50-th">
      <th colspan="3">RECAPITULATION (EN D.A)</th>
      <th colspan="3">Cadres réservés</th>
    </tr>
    <tr>
      <td colspan="3" style="padding:0;vertical-align:top">
        <table class="g50-table" style="border:none;width:100%">
          ${recapRows}
          <tr class="recap-total">
            <td class="recap-line">MONTANT TOTAL A PAYER</td>
            <td class="recap-acct"></td>
            <td class="recap-amt num">${irg}</td>
          </tr>
        </table>
      </td>
      <td style="padding:2px;vertical-align:top;width:18%;border:1px solid #000">
        <div style="font-weight:700;font-size:6.5pt;margin-bottom:1mm">Cadre contribuable</div>
        <div style="font-size:6.5pt">Certifié sincère et véritable…</div>
        <div style="font-size:7pt;margin-top:1mm">A <strong>${v('certCity')}</strong> le <strong>${v('certDateOnly')}</strong></div>
        <div style="margin-top:4mm;font-size:6.5pt">Cachet et signature :</div>
        <div style="height:20mm"></div>
      </td>
      <td style="padding:2px;vertical-align:top;width:18%;border:1px solid #000">
        <div style="font-weight:700;font-size:6.5pt;margin-bottom:1mm">Cadre recette</div>
        <div style="font-size:6.5pt">Reçu ce jour la présente déclaration…</div>
        <div style="height:20mm"></div>
      </td>
      <td style="padding:2px;vertical-align:top;width:18%;border:1px solid #000">
        <div style="font-weight:700;font-size:6.5pt;margin-bottom:1mm">Cadre inspection</div>
        <div style="font-size:6.5pt">Enregistrée le : …</div>
        <div style="height:20mm"></div>
      </td>
    </tr>
  </table>
</section>
</body>
</html>`;
}
