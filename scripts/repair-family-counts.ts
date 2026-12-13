/**
 * Sync children_count / children_over_10 from dependents (AF &lt;22, majoration ≥10).
 *
 *   npx tsx scripts/repair-family-counts.ts
 *   npx tsx scripts/repair-family-counts.ts --dry-run
 */
import fs from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { buildFamilyCountSyncOps } from '../packages/shared/src/legacy/syncFamilyCounts.ts';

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
    fs.copyFileSync(dbPath, `${dbPath}.bak-family-${stamp}`);
    console.log('Backup ok');
  }

  const db = new DatabaseSync(dbPath);
  const now = new Date().toISOString();
  const employees = db
    .prepare(`SELECT id FROM employees WHERE is_deleted=0`)
    .all() as { id: string }[];
  const dependents = db
    .prepare(
      `SELECT employee_id, birth_date, relation_type FROM employee_dependents WHERE is_deleted=0`,
    )
    .all() as { employee_id: string; birth_date: string | null; relation_type: string | null }[];

  const before = db
    .prepare(
      `SELECT sum(children_count) AS ch, sum(children_over_10) AS o10 FROM employees WHERE is_deleted=0`,
    )
    .get();
  console.log('Before', before, 'deps', dependents.length);

  const ops = buildFamilyCountSyncOps(employees, dependents, now);
  if (!dry) {
    for (const op of ops) {
      if (op.kind === 'exec') db.exec(op.sql);
    }
  }
  const after = db
    .prepare(
      `SELECT sum(children_count) AS ch, sum(children_over_10) AS o10,
              sum(CASE WHEN children_over_10>0 THEN 1 ELSE 0 END) AS workers_o10
       FROM employees WHERE is_deleted=0`,
    )
    .get();
  console.log(`After${dry ? ' (dry — unchanged)' : ''}`, after, 'ops', ops.length);
}

main();
