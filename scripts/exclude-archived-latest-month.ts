/**
 * Heal existing DB: soft-delete archived workers from latest imported month.
 * (Same step as paradox-import/pull.ts after archive list.)
 *
 *   npx tsx scripts/exclude-archived-latest-month.ts --dry-run
 *   npx tsx scripts/exclude-archived-latest-month.ts
 */
import fs from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { buildExcludeArchivedFromLatestMonthOps } from '../packages/shared/src/legacy/excludeArchivedFromLatestMonth.ts';

function appDbPath(): string {
  const appdata = process.env.APPDATA ?? path.join(homedir(), 'AppData', 'Roaming');
  return path.join(appdata, 'dz.wilaya.ojordesk', 'ojordesk.db');
}

const dry = process.argv.includes('--dry-run');
const dbPath = appDbPath();
if (!fs.existsSync(dbPath)) {
  console.error('DB not found:', dbPath);
  process.exit(1);
}

const db = new DatabaseSync(dbPath);
db.exec('PRAGMA busy_timeout = 60000');

const latest = db
  .prepare(
    `SELECT year, month FROM payroll_runs
     WHERE is_deleted=0 AND status='imported'
     ORDER BY year DESC, month DESC LIMIT 1`,
  )
  .get() as { year: number; month: number } | undefined;

const count = db
  .prepare(
    `SELECT COUNT(*) AS n FROM payslips p
     JOIN payroll_runs r ON r.id=p.run_id AND r.is_deleted=0
     JOIN employees e ON e.id=p.employee_id AND e.is_deleted=0
     WHERE p.is_deleted=0 AND IFNULL(e.status_code,'1')='0'
       AND r.status='imported'
       AND (r.year*100+r.month)=(
         SELECT MAX(year*100+month) FROM payroll_runs
         WHERE is_deleted=0 AND status='imported'
       )`,
  )
  .get() as { n: number };

console.log('Latest imported', latest, 'archived slips to remove', count.n);

if (!dry && count.n > 0) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  fs.copyFileSync(dbPath, `${dbPath}.bak-excl-arch-${stamp}`);
  const now = new Date().toISOString();
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const op of buildExcludeArchivedFromLatestMonthOps(now)) {
      if (op.kind === 'exec') db.exec(op.sql);
    }
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  console.log('Removed', count.n, 'slips from', latest);
} else if (dry) {
  console.log('Dry-run only');
}

db.close();
