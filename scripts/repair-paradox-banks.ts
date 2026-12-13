/**
 * Heal live ojordesk.db after Paradox import mapped Paie_old CD_BANQUE
 * through Paie_new legacy_code (CCP→TRESOR, orphans with NULL PM).
 *
 *   npx tsx scripts/repair-paradox-banks.ts
 *   npx tsx scripts/repair-paradox-banks.ts --dry-run
 */
import fs from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { PARADOX_CD_BANQUE_TO_SEED_CODE } from '../packages/shared/src/legacy/paradoxBankMap.ts';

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

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backup = `${dbPath}.bak-banks-${stamp}`;
  if (!dry) {
    fs.copyFileSync(dbPath, backup);
    console.log('Backup:', backup);
  }

  const db = new DatabaseSync(dbPath);
  const now = new Date().toISOString();

  const seeds = db
    .prepare(
      `SELECT id, code, payment_method_id FROM ref_bank
       WHERE is_deleted=0 AND payment_method_id IS NOT NULL`,
    )
    .all() as { id: string; code: string; payment_method_id: string }[];
  const seedByCode = new Map(seeds.map((s) => [s.code.toUpperCase(), s]));

  const ccp = seedByCode.get('CCP');
  const tresor = seedByCode.get('TRESOR');
  if (!ccp || !tresor) {
    console.error('Missing seed CCP/TRESOR banks');
    process.exit(1);
  }

  const countOn = (bankId: string) =>
    (
      db
        .prepare(`SELECT count(*) AS n FROM employees WHERE is_deleted=0 AND bank_id=?`)
        .get(bankId) as { n: number }
    ).n;

  console.log('Before: TRESOR seed', countOn(tresor.id), '| CCP seed', countOn(ccp.id));

  // 1) Paradox CD 11 was resolved via seed legacy_code 11 → TRESOR; move to CCP.
  const misCcp = countOn(tresor.id);
  if (!dry && misCcp > 0) {
    db.prepare(
      `UPDATE employees SET bank_id=?, payment_method_id=?, updated_at=?, is_synced=0
       WHERE is_deleted=0 AND bank_id=?`,
    ).run(ccp.id, ccp.payment_method_id, now, tresor.id);
  }
  console.log(`${dry ? 'Would move' : 'Moved'} ${misCcp} workers TRESOR→CCP (Paradox code 11)`);

  // 2) Orphan banks created as code='12'..'22' with NULL payment_method_id
  const orphans = db
    .prepare(
      `SELECT id, code FROM ref_bank
       WHERE is_deleted=0 AND code GLOB '[0-9]*'`,
    )
    .all() as { id: string; code: string }[];

  let remounted = 0;
  for (const o of orphans) {
    const seedCode = PARADOX_CD_BANQUE_TO_SEED_CODE[o.code];
    if (!seedCode) {
      console.warn('No map for orphan bank code', o.code);
      continue;
    }
    const seed = seedByCode.get(seedCode);
    if (!seed) {
      console.warn('Seed missing for', seedCode, '(orphan', o.code + ')');
      continue;
    }
    const n = countOn(o.id);
    if (!dry) {
      db.prepare(
        `UPDATE employees SET bank_id=?, payment_method_id=?, updated_at=?, is_synced=0
         WHERE is_deleted=0 AND bank_id=?`,
      ).run(seed.id, seed.payment_method_id, now, o.id);
      db.prepare(
        `UPDATE ref_bank SET is_deleted=1, updated_at=?, is_synced=0 WHERE id=?`,
      ).run(now, o.id);
    }
    console.log(
      `${dry ? 'Would remount' : 'Remounted'} ${n} workers bank ${o.code} → ${seedCode}`,
    );
    remounted += n;
  }

  const byPm = db
    .prepare(
      `SELECT COALESCE(pm.code,'(null)') AS pm, count(*) AS n
       FROM employees e
       LEFT JOIN ref_payment_method pm ON pm.id=e.payment_method_id
       WHERE e.is_deleted=0
       GROUP BY 1 ORDER BY n DESC`,
    )
    .all();
  console.log('After PM distribution:', byPm);
  console.log(`Orphan remounts: ${remounted}${dry ? ' (dry-run)' : ''}`);
}

main();
