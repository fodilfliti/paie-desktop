/**
 * Align filiere_code with grade (same rules as mapParadoxFiliere):
 *   - تقني / أستغلال → technique
 *   - تقني … إعلام آلي → administratif (Paradox ISAA)
 *
 *   npx tsx scripts/repair-filiere-from-grade.ts
 *   npx tsx scripts/repair-filiere-from-grade.ts --dry-run
 */
import fs from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { looksLikeTechniqueFiliere } from '../packages/shared/src/legacy/mapParadoxEmployee.ts';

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
    fs.copyFileSync(dbPath, `${dbPath}.bak-filiere-${stamp}`);
    console.log('Backup ok');
  }

  const db = new DatabaseSync(dbPath);
  const now = new Date().toISOString();
  const rows = db
    .prepare(
      `SELECT e.id, e.matricule, e.filiere_code, g.name_ar, g.name_fr
       FROM employees e
       LEFT JOIN employee_career c ON c.id = (
         SELECT c2.id FROM employee_career c2
         WHERE c2.employee_id=e.id AND c2.is_deleted=0 AND c2.effective_to IS NULL
         ORDER BY c2.updated_at DESC LIMIT 1
       )
       LEFT JOIN ref_grade g ON g.id=c.grade_id AND g.is_deleted=0
       WHERE e.is_deleted=0 AND IFNULL(e.filiere_code,'') != 'contractuel'`,
    )
    .all() as {
    id: string;
    matricule: string;
    filiere_code: string | null;
    name_ar: string | null;
    name_fr: string | null;
  }[];

  let n = 0;
  for (const r of rows) {
    const want = looksLikeTechniqueFiliere(r.name_ar, r.name_fr)
      ? 'technique'
      : 'administratif';
    const have = r.filiere_code === 'technique' ? 'technique' : 'administratif';
    if (want === have) continue;
    console.log(`${r.matricule}: ${have} → ${want} (${r.name_ar})`);
    if (!dry) {
      db.prepare(
        `UPDATE employees SET filiere_code=?, updated_at=?, is_synced=0 WHERE id=?`,
      ).run(want, now, r.id);
    }
    n += 1;
  }
  console.log(dry ? `Dry-run: would update ${n}` : `Updated ${n}`);
  db.close();
}

main();
