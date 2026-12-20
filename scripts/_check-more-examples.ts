import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  brutComptable,
  calculatePayslipReference,
  calculatePrimePoste,
  isMarriedForAllowances,
  isSingleForAllowances,
} from '../packages/shared/src/payroll/engine.ts';
import { looksLikeTechniqueFiliere } from '../packages/shared/src/legacy/mapParadoxEmployee.ts';
import type { Filiere } from '../packages/shared/src/payroll/engine.ts';

function pad(m: string) {
  return m.replace(/\D/g, '').padStart(6, '0');
}
function money(v: unknown): number {
  if (v == null || v === '') return 0;
  const n = Number(String(v).replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}
function decode(enc: unknown): number | null {
  if (enc == null || enc === '') return null;
  const s = String(enc);
  if (s.startsWith('dev:')) return Number(Buffer.from(s.slice(4), 'base64').toString('utf8'));
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const exportDir = path.join(
  'c:/Users/lemsa/Documents/wilaya/paie/paie-desktop/.data/paradox-export',
);
const db = new DatabaseSync(
  path.join(process.env.APPDATA!, 'dz.wilaya.ojordesk', 'ojordesk.db'),
  { readOnly: true },
);

function loadPaper(mm: string, mat: string) {
  let best: Record<string, unknown> | null = null;
  for (const f of ['elements_paie.jsonl', 'historique_paie.jsonl']) {
    const p = path.join(exportDir, f);
    if (!fs.existsSync(p)) continue;
    for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
      if (!line.trim()) continue;
      const o = JSON.parse(line) as Record<string, unknown>;
      if (pad(String(o.MATRICULE ?? '')) !== mat) continue;
      if (String(o.MOIS_ANNEE) !== mm) continue;
      best = o;
    }
  }
  return best;
}

function filiereOf(code: string | null, grade: string | null): Filiere {
  if (code === 'contractuel') return 'contractuel';
  if (code === 'technique' || looksLikeTechniqueFiliere(grade)) return 'technique';
  return 'administratif';
}

const mats = ['031095', '031331'];
const userNets: Record<string, number> = {
  '031095': 48419.26,
  '031331': 47575.65,
};

for (const mat of mats) {
  console.log('\n========', mat, '========');
  const p = loadPaper('112026', mat);
  const emp = db
    .prepare(
      `SELECT e.filiere_code, e.marital_status, e.children_count, e.children_over_10,
              e.spouse_unemployed, e.is_handicapped,
              c.category_no, c.base_index, c.echelon_index, c.poste_superieur_index,
              g.name_ar AS grade_ar
       FROM employees e
       LEFT JOIN employee_career c ON c.id=(
         SELECT c2.id FROM employee_career c2 WHERE c2.employee_id=e.id AND c2.is_deleted=0
         AND c2.effective_to IS NULL ORDER BY c2.updated_at DESC LIMIT 1)
       LEFT JOIN ref_grade g ON g.id=c.grade_id
       WHERE e.matricule=?`,
    )
    .get(mat) as Record<string, unknown>;

  console.log('YOU SAID net', userNets[mat]);
  console.log('PAPER Nov', {
    net: money(p?.NET),
    brut: money(p?.BRUT),
    BASE: money(p?.BASE),
    IEP: money(p?.IEP),
    IND: money(p?.INDICE),
    NIEP: money(p?.NBRE_IEP),
    ICR: money(p?.ICR),
    TP: money(p?.TP),
    OS: money(p?.RETENUES_OS),
    matchYourNet: Math.abs(money(p?.NET) - userNets[mat]) < 0.02,
  });
  console.log('CAREER', {
    grade: emp.grade_ar,
    filiere: emp.filiere_code,
    base: emp.base_index,
    iepPts: emp.echelon_index,
    poste: emp.poste_superieur_index,
  });

  for (const [y, m] of [
    [2026, 11],
    [2026, 12],
  ] as const) {
    const slip = db
      .prepare(
        `SELECT p.id, p.net_enc, p.gross_enc, p.oeuvre_social_da
         FROM payslips p
         JOIN payroll_runs r ON r.id=p.run_id AND r.year=? AND r.month=?
         JOIN employees e ON e.id=p.employee_id WHERE e.matricule=?`,
      )
      .get(y, m, mat) as Record<string, unknown> | undefined;
    if (!slip) {
      console.log(`DB ${y}-${m}: no slip`);
      continue;
    }
    const lines = db
      .prepare(`SELECT code, amount_enc FROM payslip_lines WHERE payslip_id=?`)
      .all(slip.id) as { code: string; amount_enc: string }[];
    const by = Object.fromEntries(lines.map((l) => [l.code, decode(l.amount_enc)]));
    console.log(`DB ${y}-${m}`, {
      net: decode(slip.net_enc),
      gross: decode(slip.gross_enc),
      os: slip.oeuvre_social_da,
      SB: by.SB ?? by.BASE,
      IEP: by.IEP,
      POSTE: by.POSTE ?? by.ICR ?? 0,
      IRA_TP: by.IRA ?? by.TP ?? 0,
    });
  }

  const filiere = filiereOf(emp.filiere_code as string, emp.grade_ar as string);
  const idx = money(p?.INDICE) || Number(emp.base_index);
  const iep = money(p?.NBRE_IEP) || Number(emp.echelon_index);
  const common = {
    pointCategorie: idx,
    pointEchelon: iep,
    categoryNo: Number(emp.category_no),
    filiere: money(p?.TP) > 0 ? ('technique' as const) : filiere,
    gradeLabel: String(emp.grade_ar ?? ''),
    married: isMarriedForAllowances(emp.marital_status as string),
    single: isSingleForAllowances(emp.marital_status as string),
    spouseUnemployed: !!emp.spouse_unemployed,
    childrenCount: Number(emp.children_count ?? 0),
    childrenOver10: Number(emp.children_over_10 ?? 0),
    isHandicapped: !!emp.is_handicapped,
    mutuelle: money(p?.MUTUELLE),
    oeuvreSocial: money(p?.RETENUES_OS),
    autresPrelevements: money(p?.RETENUES) + money(p?.SOLIDARITE),
    rendementMensuel: money(p?.SP),
  };

  const noPoste = calculatePayslipReference({ ...common, primePoste: 0 });
  const withCareerPoste = calculatePayslipReference({
    ...common,
    primePoste: calculatePrimePoste(emp.poste_superieur_index as number | null),
  });
  const paperPoste =
    money(p?.ICR) > 0 ? calculatePrimePoste(Math.round(money(p?.ICR) / 45)) : 0;
  const withPaperPoste = calculatePayslipReference({
    ...common,
    primePoste: paperPoste,
  });

  console.log('CALC paper indices, poste=0', {
    brut: brutComptable(noPoste),
    net: noPoste.net,
    gapNet: Math.round((money(p?.NET) - noPoste.net) * 100) / 100,
  });
  console.log('CALC paper indices, career poste', {
    postePts: emp.poste_superieur_index,
    posteDa: withCareerPoste.primePoste,
    brut: brutComptable(withCareerPoste),
    net: withCareerPoste.net,
    gapNet: Math.round((money(p?.NET) - withCareerPoste.net) * 100) / 100,
    gapBrut: Math.round((brutComptable(withCareerPoste) - money(p?.BRUT)) * 100) / 100,
  });
  console.log('CALC paper indices, paper ICR poste', {
    paperIcr: money(p?.ICR),
    posteDa: paperPoste,
    net: withPaperPoste.net,
    gapNet: Math.round((money(p?.NET) - withPaperPoste.net) * 100) / 100,
  });
}
db.close();
