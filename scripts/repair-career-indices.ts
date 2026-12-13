/**
 * Sync employee_career base_index / echelon_index (درجة) from ref_category_scale.
 * Fixes stale Paradox NBRE_IEP left on career after import (e.g. 145 vs scale e6=174).
 *
 *   npx tsx scripts/repair-career-indices.ts
 *   npx tsx scripts/repair-career-indices.ts --dry-run
 */
import fs from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { syncCareerIndicesFromScaleRows } from '../packages/shared/src/legacy/healCareerIndices.ts';
import type { CategoryScaleRow } from '../packages/shared/src/payroll/categoryScale.ts';

function appDbPath(): string {
  const appdata = process.env.APPDATA ?? path.join(homedir(), 'AppData', 'Roaming');
  return path.join(appdata, 'dz.wilaya.ojordesk', 'ojordesk.db');
}

function main() {
  const dry = process.argv.includes('--dry-run');
  const dbPath = appDbPath();
  if (!fs.existsSync(dbPath)) {
    console.error('DB not found:', dbPath);
    process.exit(1);
  }

  if (!dry) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backup = `${dbPath}.bak-career-idx-${stamp}`;
    fs.copyFileSync(dbPath, backup);
    console.log('Backup:', backup);
  }

  const db = new DatabaseSync(dbPath);
  const now = new Date().toISOString();

  const careers = db
    .prepare(
      `SELECT id, category_no, echelon, base_index, echelon_index
       FROM employee_career WHERE is_deleted=0`,
    )
    .all() as {
    id: string;
    category_no: number | null;
    echelon: number | null;
    base_index: number | null;
    echelon_index: number | null;
  }[];

  const scales = db
    .prepare(
      `SELECT category_no, base_index, e1, e2, e3, e4, e5, e6, e7, e8, e9, e10, e11, e12
       FROM ref_category_scale WHERE is_deleted=0`,
    )
    .all() as CategoryScaleRow[];

  const ops = syncCareerIndicesFromScaleRows(careers, scales, now);
  console.log(`Careers: ${careers.length}; would sync: ${ops.length}${dry ? ' (dry-run)' : ''}`);

  if (!dry) {
    for (const op of ops) {
      if (op.kind === 'exec') db.exec(op.sql);
    }
  }

  const sample = db
    .prepare(
      `SELECT e.matricule, c.category_no, c.echelon, c.base_index, c.echelon_index, c.poste_superieur_index
       FROM employees e
       JOIN employee_career c ON c.employee_id=e.id AND c.is_deleted=0 AND c.effective_to IS NULL
       WHERE e.matricule IN ('031326','031418','031330') AND e.is_deleted=0
       ORDER BY e.matricule`,
    )
    .all();
  console.log('sample', sample);
  db.close();
}

main();
