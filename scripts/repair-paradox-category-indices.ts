/**
 * Heal category + الرقم الاستدلالي after Paradox import used stale CATEGORIE
 * instead of Delphi new_cat from CAT_SEC_ORIGINE (copy 7,2).
 *
 * Optional: overlay latest INDICE / NBRE_IEP from paradox JSONL export.
 *
 *   npx tsx scripts/repair-paradox-category-indices.ts
 *   npx tsx scripts/repair-paradox-category-indices.ts --export-dir .data/paradox-export
 *   npx tsx scripts/repair-paradox-category-indices.ts --dry-run
 */
import fs from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { resolveParadoxCategoryNo } from '../packages/shared/src/legacy/paradoxCatSec.ts';
import {
  echelonPointsFromScale,
  type CategoryScaleRow,
} from '../packages/shared/src/payroll/categoryScale.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function appDbPath(): string {
  const appdata = process.env.APPDATA ?? path.join(homedir(), 'AppData', 'Roaming');
  return path.join(appdata, 'dz.wilaya.ojordesk', 'ojordesk.db');
}

function arg(name: string, fallback?: string): string | undefined {
  const i = process.argv.indexOf(name);
  if (i >= 0 && process.argv[i + 1]) return process.argv[i + 1];
  return fallback;
}

function loadLatestSlipIndices(exportDir: string): Map<
  string,
  { indice: number | null; nbreIep: number | null; mo: string }
> {
  const out = new Map<string, { indice: number | null; nbreIep: number | null; mo: string }>();
  for (const file of ['elements_paie.jsonl', 'historique_paie.jsonl']) {
    const p = path.join(exportDir, file);
    if (!fs.existsSync(p)) continue;
    for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
      if (!line.trim()) continue;
      const r = JSON.parse(line) as Record<string, unknown>;
      const mat = String(r.MATRICULE ?? '').trim();
      const mo = String(r.MOIS_ANNEE ?? '').trim();
      if (!mat || !mo) continue;
      const prev = out.get(mat);
      if (prev && prev.mo >= mo) continue;
      const indiceRaw = r.INDICE;
      const iepRaw = r.NBRE_IEP;
      const indice =
        indiceRaw == null || indiceRaw === ''
          ? null
          : Number.parseInt(String(Number(indiceRaw)), 10);
      const nbreIep =
        iepRaw == null || iepRaw === ''
          ? null
          : Number.parseInt(String(Number(iepRaw)), 10);
      out.set(mat, {
        mo,
        indice: Number.isFinite(indice as number) ? (indice as number) : null,
        nbreIep: Number.isFinite(nbreIep as number) ? (nbreIep as number) : null,
      });
    }
  }
  return out;
}

function main() {
  const dry = process.argv.includes('--dry-run');
  const exportDir =
    arg('--export-dir') ?? path.join(ROOT, '.data', 'paradox-export');
  const dbPath = appDbPath();
  if (!fs.existsSync(dbPath)) {
    console.error('DB not found:', dbPath);
    process.exit(1);
  }

  if (!dry) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backup = `${dbPath}.bak-cat-idx-${stamp}`;
    fs.copyFileSync(dbPath, backup);
    console.log('Backup:', backup);
  }

  const slipIdx = fs.existsSync(exportDir)
    ? loadLatestSlipIndices(exportDir)
    : new Map();
  console.log('Latest slip indices loaded:', slipIdx.size, 'from', exportDir);

  const db = new DatabaseSync(dbPath);
  const now = new Date().toISOString();

  const scales = db
    .prepare(
      `SELECT category_no, base_index, e1, e2, e3, e4, e5, e6, e7, e8, e9, e10, e11, e12
       FROM ref_category_scale WHERE is_deleted=0`,
    )
    .all() as CategoryScaleRow[];
  const scaleByCat = new Map(scales.map((s) => [Number(s.category_no), s]));

  const rows = db
    .prepare(
      `SELECT e.id AS employee_id, e.matricule, e.cat_sec_origine,
              c.id AS career_id, c.category_no, c.echelon, c.base_index, c.echelon_index
       FROM employees e
       JOIN employee_career c ON c.employee_id=e.id AND c.is_deleted=0
       WHERE e.is_deleted=0`,
    )
    .all() as {
    employee_id: string;
    matricule: string;
    cat_sec_origine: string | null;
    career_id: string;
    category_no: number | null;
    echelon: number | null;
    base_index: number | null;
    echelon_index: number | null;
  }[];

  let catChanged = 0;
  let idxChanged = 0;
  const examples: string[] = [];

  const upd = db.prepare(
    `UPDATE employee_career SET category_no=?, base_index=?, echelon_index=?,
       updated_at=?, is_synced=0
     WHERE id=? AND is_deleted=0`,
  );

  for (const row of rows) {
    const newCat = resolveParadoxCategoryNo(row.cat_sec_origine, row.category_no);
    if (newCat == null) continue;
    const scale = scaleByCat.get(newCat);
    const slip = slipIdx.get(row.matricule);

    let base =
      slip?.indice != null
        ? slip.indice
        : (scale?.base_index ?? row.base_index);
    let echIdx =
      slip?.nbreIep != null
        ? slip.nbreIep
        : echelonPointsFromScale(scale, row.echelon) ?? row.echelon_index;

    const catDiff = row.category_no !== newCat;
    const idxDiff = row.base_index !== base || row.echelon_index !== echIdx;
    if (!catDiff && !idxDiff) continue;

    if (catDiff) catChanged++;
    if (idxDiff) idxChanged++;
    if (examples.length < 8) {
      examples.push(
        `${row.matricule}: cat ${row.category_no}→${newCat}, base ${row.base_index}→${base}, deg ${row.echelon_index}→${echIdx}`,
      );
    }

    if (!dry) {
      upd.run(newCat, base, echIdx, now, row.career_id);
    }
  }

  console.log(`Category updates: ${catChanged}; index updates: ${idxChanged}${dry ? ' (dry-run)' : ''}`);
  for (const e of examples) console.log(' ', e);

  const brahim = db
    .prepare(
      `SELECT e.matricule, e.name_ar_full, c.category_no, c.base_index, c.echelon_index, c.echelon
       FROM employees e JOIN employee_career c ON c.employee_id=e.id AND c.is_deleted=0
       WHERE e.matricule='031330'`,
    )
    .get();
  console.log('Brahim after:', brahim);
}

main();
