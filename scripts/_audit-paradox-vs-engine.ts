/**
 * Double-check: archive + formula fidelity vs Paradox (paper indices + OS).
 *   npx tsx scripts/_audit-paradox-vs-engine.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import {
  calculatePayslipReference,
  calculatePrimePoste,
  isMarriedForAllowances,
  isSingleForAllowances,
  type Filiere,
} from '../packages/shared/src/payroll/engine.ts';
import { looksLikeTechniqueFiliere } from '../packages/shared/src/legacy/mapParadoxEmployee.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const exportDir = path.join(ROOT, '.data', 'paradox-export');
const archiveList = path.join(ROOT, 'scripts', 'paradox-import', 'archive-matricules-2026.txt');
const dbPath = path.join(process.env.APPDATA!, 'dz.wilaya.ojordesk', 'ojordesk.db');

function pad(m: string) {
  return m.replace(/\D/g, '').padStart(6, '0');
}

function money(v: unknown): number {
  if (v == null || v === '') return 0;
  const n = Number(String(v).replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

function loadLatestPays(): Map<string, Record<string, unknown>> {
  const best = new Map<string, Record<string, unknown>>();
  for (const f of ['elements_paie.jsonl', 'historique_paie.jsonl']) {
    const p = path.join(exportDir, f);
    if (!fs.existsSync(p)) continue;
    for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
      if (!line.trim()) continue;
      const o = JSON.parse(line) as Record<string, unknown>;
      const mat = pad(String(o.MATRICULE ?? ''));
      if (!mat || mat === '000000') continue;
      const mo = String(o.MOIS_ANNEE ?? '');
      const prev = best.get(mat);
      if (!prev || mo > String(prev.MOIS_ANNEE ?? '')) best.set(mat, { ...o, _file: f });
    }
  }
  return best;
}

function filiereOf(
  code: string | null | undefined,
  gradeAr: string | null | undefined,
  gradeFr: string | null | undefined,
): Filiere {
  if (code === 'contractuel') return 'contractuel';
  if (code === 'technique' || looksLikeTechniqueFiliere(gradeAr, gradeFr)) return 'technique';
  return 'administratif';
}

function main() {
  const wantArchive = new Set(
    fs
      .readFileSync(archiveList, 'utf8')
      .split(/\r?\n/)
      .map((l) => pad(l.trim()))
      .filter((m) => m && m !== '000000'),
  );
  const pays = loadLatestPays();
  const db = new DatabaseSync(dbPath, { readOnly: true });

  const emps = db
    .prepare(
      `SELECT e.id, e.matricule, e.status_code, e.filiere_code, e.marital_status,
              e.children_count, e.children_over_10, e.spouse_unemployed, e.is_handicapped,
              c.category_no, g.name_ar AS grade_ar, g.name_fr AS grade_fr
       FROM employees e
       LEFT JOIN employee_career c ON c.id=(
         SELECT c2.id FROM employee_career c2
         WHERE c2.employee_id=e.id AND c2.is_deleted=0 AND c2.effective_to IS NULL
         ORDER BY c2.updated_at DESC LIMIT 1)
       LEFT JOIN ref_grade g ON g.id=c.grade_id AND g.is_deleted=0
       WHERE e.is_deleted=0`,
    )
    .all() as Record<string, unknown>[];

  const byMat = new Map(emps.map((e) => [pad(String(e.matricule ?? '')), e]));

  let archivedOk = 0;
  let archiveStillActive: string[] = [];
  let archiveMissing: string[] = [];
  for (const m of [...wantArchive].sort()) {
    const e = byMat.get(m);
    if (!e) {
      archiveMissing.push(m);
      continue;
    }
    if (String(e.status_code) === '0') archivedOk += 1;
    else archiveStillActive.push(m);
  }

  console.log('=== ARCHIVE ===');
  console.log({
    listSize: wantArchive.size,
    archivedOk,
    stillActive: archiveStillActive.length,
    missingInDb: archiveMissing.length,
    dbActive: emps.filter((e) => String(e.status_code) !== '0').length,
    dbArchived: emps.filter((e) => String(e.status_code) === '0').length,
  });

  // Imported payslip OS coverage
  const osRows = db
    .prepare(
      `SELECT r.year, r.month,
              COUNT(*) AS slips,
              SUM(CASE WHEN IFNULL(p.oeuvre_social_da,0)>0 THEN 1 ELSE 0 END) AS with_os,
              ROUND(SUM(IFNULL(p.oeuvre_social_da,0)),2) AS os_sum
       FROM payslips p
       JOIN payroll_runs r ON r.id=p.run_id
       WHERE p.is_deleted=0 AND r.is_deleted=0
       GROUP BY r.year, r.month
       ORDER BY r.year DESC, r.month DESC
       LIMIT 8`,
    )
    .all();
  console.log('=== IMPORTED / CURRENT RUNS — œuvre sociale (social debt) ===');
  console.log(osRows);

  type Gap = {
    mat: string;
    month: string;
    paperNet: number;
    engNet: number;
    gap: number;
    filiere: string;
    grade: string;
    os: number;
    sp: number;
  };
  const gaps: Gap[] = [];
  let matched = 0;
  let skippedEmpty = 0;
  let withOs = 0;

  for (const e of emps) {
    if (String(e.status_code) === '0') continue;
    const mat = pad(String(e.matricule ?? ''));
    const pay = pays.get(mat);
    if (!pay) continue;
    const paperNet = money(pay.NET);
    const paperBase = money(pay.BASE);
    if (paperNet === 0 && paperBase === 0) {
      skippedEmpty += 1;
      continue;
    }

    const pointCategorie = money(pay.INDICE) || Math.round(paperBase / 45);
    const pointEchelon = money(pay.NBRE_IEP);
    const icr = money(pay.ICR);
    const postePts = icr > 0 ? Math.round(icr / 45) : null;
    const mut = money(pay.MUTUELLE);
    const os = money(pay.RETENUES_OS);
    const other = money(pay.RETENUES) + money(pay.SOLIDARITE);
    const sp = money(pay.SP);
    if (os > 0) withOs += 1;

    // Prefer paper TP>0 as technique signal when grade heuristic conflicts
    const tp = money(pay.TP);
    let filiere = filiereOf(
      e.filiere_code as string,
      e.grade_ar as string,
      e.grade_fr as string,
    );
    if (tp > 0) filiere = 'technique';
    else if (tp === 0 && money(pay.NUISANCE) > 0 && money(pay.AUTRES_INDEMNITES) > 0) {
      // ISAA path typical of administratif (or contractuel with different rates)
      if (filiere === 'technique' && !looksLikeTechniqueFiliere(e.grade_ar as string)) {
        filiere = 'administratif';
      }
    }

    const cat = Number(e.category_no ?? 0) || Math.max(1, Math.round(pointCategorie / 60));

    const calc = calculatePayslipReference({
      pointCategorie,
      pointEchelon,
      categoryNo: cat,
      filiere,
      gradeLabel: String(e.grade_ar ?? ''),
      married: isMarriedForAllowances(e.marital_status as string),
      single: isSingleForAllowances(e.marital_status as string),
      spouseUnemployed: !!e.spouse_unemployed,
      childrenCount: Number(e.children_count ?? 0),
      childrenOver10: Number(e.children_over_10 ?? 0),
      isHandicapped: !!e.is_handicapped,
      primePoste: calculatePrimePoste(postePts),
      mutuelle: mut,
      oeuvreSocial: os,
      autresPrelevements: other,
      rendementMensuel: sp,
    });

    const gap = Math.round((paperNet - calc.net) * 100) / 100;
    if (Math.abs(gap) < 0.05) matched += 1;
    else {
      gaps.push({
        mat,
        month: String(pay.MOIS_ANNEE),
        paperNet,
        engNet: calc.net,
        gap,
        filiere,
        grade: String(e.grade_ar ?? ''),
        os,
        sp,
      });
    }
  }

  gaps.sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));
  console.log('=== FORMULA vs PARADOX (paper indices + ICR + SP + OS) ===');
  console.log({
    matched,
    mismatched: gaps.length,
    skippedEmptyPaper: skippedEmpty,
    activeWithOsOnPaper: withOs,
    matchPct: `${Math.round((matched / Math.max(1, matched + gaps.length)) * 1000) / 10}%`,
  });
  console.log('Top remaining gaps:');
  for (const g of gaps.slice(0, 20)) {
    console.log(
      `${g.mat} ${g.month} paper=${g.paperNet} eng=${g.engNet} gap=${g.gap} ` +
        `fil=${g.filiere} os=${g.os} sp=${g.sp} | ${g.grade}`,
    );
  }

  // 031418 spotlight
  const e418 = byMat.get('031418');
  const p418 = pays.get('031418');
  if (e418 && p418) {
    console.log('=== 031418 ===', {
      filiere: e418.filiere_code,
      grade: e418.grade_ar,
      paperNet: money(p418.NET),
      paperOs: money(p418.RETENUES_OS),
      paperMonth: p418.MOIS_ANNEE,
    });
  }

  db.close();
}

main();
