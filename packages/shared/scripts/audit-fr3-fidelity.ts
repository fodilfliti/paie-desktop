/**
 * CLI: extract FR3 page meta for ready catalog reports → stdout markdown table rows.
 * Usage (from paie-desktop): node --import tsx packages/shared/scripts/audit-fr3-fidelity.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { summarizeFr3 } from '../src/print/fr3Parse.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const workspaceRoot = path.resolve(__dirname, '../../../..');
const fr3Dir = path.join(workspaceRoot, 'paie_new/personnel_app/rapports');

/** Ready catalog reports → HTML builder expectation */
const READY: {
  id: string;
  fr3: string | null;
  html: string;
  htmlExpect: string;
  tier: 'P0' | 'P1' | 'P2';
  note?: string;
}[] = [
  { id: 'mandat', fr3: 'mandat_paie.fr3', html: 'mandatHtml', htmlExpect: 'mandat-320', tier: 'P0' },
  { id: 'mandat_pri', fr3: 'mandat_pri.fr3', html: 'mandatHtml', htmlExpect: 'mandat-320', tier: 'P0' },
  { id: 'cnas', fr3: 'r_cnas_global.fr3', html: 'cnasHtml', htmlExpect: 'a4-portrait-10', tier: 'P0' },
  { id: 'cos', fr3: 'r_cos.fr3', html: 'cosHtml', htmlExpect: 'a4-portrait-10', tier: 'P0' },
  { id: 'decompte_adm', fr3: 'r_decompte_adm.fr3', html: 'decompteHtml', htmlExpect: 'a4-portrait-10', tier: 'P0' },
  { id: 'decompte_tec', fr3: 'r_decompte_tec.fr3', html: 'decompteHtml', htmlExpect: 'a4-portrait-10', tier: 'P0' },
  { id: 'decompte_cont', fr3: 'r_decompte_cont.fr3', html: 'decompteHtml', htmlExpect: 'a4-portrait-10', tier: 'P0' },
  { id: 'payslip', fr3: 'paie_print.fr3', html: 'bulletinHtml', htmlExpect: 'a4-portrait-10', tier: 'P0' },
  { id: 'paie_mensuelle', fr3: 'r_paie_mensuelle.fr3', html: 'bulletinHtml', htmlExpect: 'a4-portrait-10', tier: 'P0' },
  { id: 'paie_all', fr3: 'r_paie_all.fr3', html: 'bulletinHtml', htmlExpect: 'a4-portrait-10', tier: 'P0' },
  { id: 'paie_tresor', fr3: 'r_paie_tresor.fr3', html: 'paieListHtml', htmlExpect: 'a3-landscape-10', tier: 'P1' },
  { id: 'paie_global', fr3: 'r_paie_global.fr3', html: 'paieListHtml', htmlExpect: 'a3-landscape-10', tier: 'P1' },
  { id: 'rendement', fr3: 'r_rendement.fr3', html: 'rendementListHtml', htmlExpect: 'a3-landscape-10', tier: 'P1' },
  { id: 'af', fr3: 'r_allocation.fr3', html: 'allocationHtml', htmlExpect: 'a3-landscape-10', tier: 'P1' },
  { id: 'prelev', fr3: 'r_prelevements.fr3', html: 'prelevementsHtml', htmlExpect: 'a4-portrait-10', tier: 'P1' },
  { id: 'bank_list', fr3: 'r_compte_emp.fr3', html: 'compteEmpHtml', htmlExpect: 'a4-portrait-10', tier: 'P1' },
  { id: 'settlement_*', fr3: null, html: 'settlement*Html', htmlExpect: 'QR-A4', tier: 'P1', note: 'Paie_old QuickReport' },
  { id: 'attestation', fr3: 'r_travail.fr3', html: 'attestationHtml', htmlExpect: 'a4-portrait-10', tier: 'P2' },
  { id: 'experience', fr3: 'r_experience.fr3', html: 'experienceHtml', htmlExpect: 'a4-portrait-10', tier: 'P2' },
  { id: 'conge', fr3: 'r_conge.fr3', html: 'congeHtml', htmlExpect: 'a4-portrait-10', tier: 'P2' },
  { id: 'absence', fr3: 'r_liste_absence.fr3', html: 'listeAbsenceHtml', htmlExpect: 'a4-portrait-10', tier: 'P2' },
  { id: 'list_tit', fr3: 'r_titulaire.fr3', html: 'listTitContHtml', htmlExpect: 'a4-portrait-10', tier: 'P2' },
  { id: 'list_cont', fr3: 'r_contractuel.fr3', html: 'listTitContHtml', htmlExpect: 'a4-portrait-10', tier: 'P2' },
  { id: 'employe', fr3: 'r_employe.fr3', html: 'ficheEmployeHtml', htmlExpect: 'a4-portrait-10', tier: 'P2' },
  { id: 'maladie', fr3: 'r_maladie.fr3', html: 'listeMaladieHtml', htmlExpect: 'a4-portrait-10', tier: 'P2' },
  { id: 'retraite', fr3: 'r_retraite.fr3', html: 'listeRetraiteHtml', htmlExpect: 'a4-portrait-10', tier: 'P2' },
  { id: 'service', fr3: 'r_service.fr3', html: 'listByRefHtml', htmlExpect: 'a4-portrait-10', tier: 'P2' },
  { id: 'grade', fr3: 'r_grade.fr3', html: 'listByRefHtml', htmlExpect: 'a4-portrait-10', tier: 'P2' },
  { id: 'ps', fr3: 'r_ps.fr3', html: 'listByRefHtml', htmlExpect: 'a4-portrait-10', tier: 'P2' },
];

function classify(
  page: ReturnType<typeof summarizeFr3>['page'],
  htmlExpect: string,
): 'PASS' | 'WARN' | 'FAIL' {
  if (!page) return 'WARN';
  if (htmlExpect === 'mandat-320') {
    if (page.paperWidthMm === 320 && page.paperHeightMm === 320 && page.leftMarginMm === 25) {
      return 'PASS';
    }
    return 'FAIL';
  }
  if (htmlExpect === 'a3-landscape-10') {
    if (page.paperWidthMm === 420 && page.landscape && page.leftMarginMm === 10) return 'PASS';
    return 'WARN';
  }
  if (htmlExpect === 'a4-portrait-10') {
    if (page.paperWidthMm === 210 && !page.landscape && page.leftMarginMm === 10) return 'PASS';
    return 'WARN';
  }
  if (htmlExpect === 'QR-A4') return 'WARN';
  return 'WARN';
}

const lines: string[] = [];
lines.push('# PRINT FIDELITY AUDIT — OjorDesk vs FR3 / QR');
lines.push('');
lines.push(`**Generated:** ${new Date().toISOString().slice(0, 10)}`);
lines.push('**Sources:** `paie_new/personnel_app/rapports/*.fr3`; settlements = Paie_old QuickReport.');
lines.push('**HTML expect:** paper kind the HTML builder should use after epic F fixes.');
lines.push('');
lines.push('| Tier | Id | FR3 / legacy | Sheet (mm) | Margins L/R/T/B | Memos/Shapes | HTML builder | Status | Notes |');
lines.push('|------|----|--------------|------------|-----------------|--------------|--------------|--------|-------|');

for (const row of READY) {
  if (!row.fr3) {
    lines.push(
      `| ${row.tier} | ${row.id} | (QR) | — | — | — | ${row.html} | WARN | ${row.note ?? ''} |`,
    );
    continue;
  }
  const fp = path.join(fr3Dir, row.fr3);
  if (!fs.existsSync(fp)) {
    lines.push(`| ${row.tier} | ${row.id} | ${row.fr3} | MISSING | — | — | ${row.html} | FAIL | file not found |`);
    continue;
  }
  const xml = fs.readFileSync(fp, 'utf8');
  const sum = summarizeFr3(xml);
  const p = sum.page!;
  const status = classify(sum.page, row.htmlExpect);
  const sheet = `${p.paperWidthMm}×${p.paperHeightMm}${p.landscape ? ' L' : ''}`;
  const margins = `${p.leftMarginMm}/${p.rightMarginMm}/${p.topMarginMm}/${p.bottomMarginMm}`;
  let notes = row.note ?? '';
  if (row.htmlExpect === 'mandat-320') {
    notes = 'HTML uses pageGeometry mandat-320 (320×320, margins 10/25/10/25)';
  }
  if (status === 'PASS' && row.tier === 'P0' && row.htmlExpect !== 'mandat-320') {
    notes = notes || 'Page meta OK; FR3 overlay available in print preview';
  }
  lines.push(
    `| ${row.tier} | ${row.id} | ${row.fr3} | ${sheet} | ${margins} | ${sum.memoCount}/${sum.shapeCount} | ${row.html} | ${status} | ${notes} |`,
  );
}

lines.push('');
lines.push('## Legend');
lines.push('');
lines.push('- **PASS** — FR3 page meta matches intended HTML geometry');
lines.push('- **FAIL** — known paper/margin mismatch (fix-critical)');
lines.push('- **WARN** — QR-only or minor; lists use shared A3 geometry');
lines.push('');
lines.push('## Out of scope');
lines.push('');
lines.push('- Unused FR3 without HTML (`sanad_paie`, promo/stat, …)');
lines.push('- Epic D etat07 G extras');
lines.push('');

const outPath = path.join(workspaceRoot, '_analysis/PRINT_FIDELITY_AUDIT.md');
fs.writeFileSync(outPath, lines.join('\n'), 'utf8');
console.log('Wrote', outPath);
