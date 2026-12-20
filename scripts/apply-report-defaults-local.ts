/**
 * Upsert current code defaults (org + tresor + export) into local ojordesk.db.
 * Close OjorDesk first if the DB is locked.
 *
 *   npx tsx scripts/apply-report-defaults-local.ts
 */
import { randomUUID } from 'node:crypto';
import { homedir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  DEFAULT_BANK_ASCII_CONFIG,
  EXPORT_SETTING_KEYS,
  orgHeaderDefaultsAsMap,
  tresorMetaDefaultsAsMap,
} from '@paie/shared';

function dbPath(): string {
  const appdata = process.env.APPDATA ?? path.join(homedir(), 'AppData', 'Roaming');
  return path.join(appdata, 'dz.wilaya.ojordesk', 'ojordesk.db');
}

function upsert(db: DatabaseSync, key: string, value: string): 'insert' | 'update' {
  const now = new Date().toISOString();
  const existing = db
    .prepare(`SELECT id FROM app_settings WHERE key=? AND is_deleted=0 LIMIT 1`)
    .get(key) as { id: string } | undefined;
  if (existing?.id) {
    db.prepare(
      `UPDATE app_settings SET value_plain=?, updated_at=?, is_synced=0 WHERE id=?`,
    ).run(value, now, existing.id);
    return 'update';
  }
  db.prepare(
    `INSERT INTO app_settings (id, key, value_plain, created_at, updated_at, is_deleted, is_synced)
     VALUES (?, ?, ?, ?, ?, 0, 0)`,
  ).run(randomUUID(), key, value, now, now);
  return 'insert';
}

const defaults: Record<string, string> = {
  ...orgHeaderDefaultsAsMap(),
  ...tresorMetaDefaultsAsMap(),
  [EXPORT_SETTING_KEYS.ccpDebit]: DEFAULT_BANK_ASCII_CONFIG.ccpDebit,
  [EXPORT_SETTING_KEYS.tresorDebit]: DEFAULT_BANK_ASCII_CONFIG.tresorDebit,
  [EXPORT_SETTING_KEYS.ordonnateurCode]: DEFAULT_BANK_ASCII_CONFIG.ordonnateurCode,
};

const file = dbPath();
console.log('DB:', file);
console.log('Keys:', Object.keys(defaults).length);

const db = new DatabaseSync(file);
db.exec('BEGIN');
try {
  let nIns = 0;
  let nUpd = 0;
  for (const [key, value] of Object.entries(defaults)) {
    const op = upsert(db, key, String(value ?? ''));
    if (op === 'insert') nIns += 1;
    else nUpd += 1;
  }
  db.exec('COMMIT');
  console.log(`OK — inserted ${nIns}, updated ${nUpd}`);
  for (const k of [
    'tresor.program_portfolio',
    'tresor.program',
    'tresor.sub_program',
    'tresor.activity',
    'tresor.sub_activity',
    'tresor.program_portfolio_label_ar',
    'tresor.program_label_ar',
    'tresor.sub_program_label_ar',
    'tresor.activity_label_ar',
    'export.ccp_debit',
  ] as const) {
    console.log(`  ${k}=${defaults[k] ?? ''}`);
  }
} catch (e) {
  db.exec('ROLLBACK');
  console.error(e);
  process.exitCode = 1;
} finally {
  db.close();
}
