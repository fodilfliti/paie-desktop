/**
 * Heal employees.arabic names from name_ar_full + French NOM/PRENOM.
 *
 *   npx tsx scripts/paradox-import/heal-arabic-names.ts [--sqlite path]
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import initSqlJs, { type Database } from 'sql.js';
import { splitArabicFullName } from '../../packages/shared/src/legacy/splitArabicFullName.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

function arg(name: string, fallback?: string): string | undefined {
  const i = process.argv.indexOf(name);
  if (i >= 0 && process.argv[i + 1]) return process.argv[i + 1];
  return fallback;
}

function defaultAppDb(): string {
  const appdata = process.env.APPDATA ?? path.join(os.homedir(), 'AppData', 'Roaming');
  return path.join(appdata, 'dz.wilaya.ojordesk', 'ojordesk.db');
}

function sqlStr(v: string | null): string {
  if (v == null) return 'NULL';
  return `'${String(v).replace(/'/g, "''")}'`;
}

async function main() {
  const sqlitePath = arg('--sqlite') || defaultAppDb();
  if (!fs.existsSync(sqlitePath)) {
    console.error('DB not found:', sqlitePath);
    process.exit(1);
  }
  const SQL = await initSqlJs({
    locateFile: () => path.join(ROOT, 'node_modules/sql.js/dist/sql-wasm.wasm'),
  });
  const db: Database = new SQL.Database(fs.readFileSync(sqlitePath));
  const res = db.exec(
    `SELECT id, name_ar_full, last_name_ar, first_name_ar, last_name_fr, first_name_fr
     FROM employees WHERE is_deleted=0 AND name_ar_full IS NOT NULL AND trim(name_ar_full) != ''`,
  );
  if (!res[0]) {
    console.log('No rows with name_ar_full');
    return;
  }
  const cols = res[0].columns;
  let updated = 0;
  const now = new Date().toISOString();
  for (const row of res[0].values) {
    const obj: Record<string, unknown> = {};
    cols.forEach((c, i) => {
      obj[c] = row[i];
    });
    const full = String(obj.name_ar_full ?? '');
    const lastAr = obj.last_name_ar != null ? String(obj.last_name_ar) : '';
    const firstAr = obj.first_name_ar != null ? String(obj.first_name_ar) : '';
    const needs =
      !firstAr.trim() ||
      lastAr.trim() === full.trim() ||
      (!lastAr.trim() && full.trim());
    if (!needs) continue;
    const split = splitArabicFullName({
      fullAr: full,
      lastNameFr: obj.last_name_fr != null ? String(obj.last_name_fr) : null,
      firstNameFr: obj.first_name_fr != null ? String(obj.first_name_fr) : null,
    });
    if (!split.lastNameAr && !split.firstNameAr) continue;
    db.run(
      `UPDATE employees SET last_name_ar=${sqlStr(split.lastNameAr)},
        first_name_ar=${sqlStr(split.firstNameAr)}, updated_at=${sqlStr(now)}, is_synced=0
       WHERE id=${sqlStr(String(obj.id))}`,
    );
    updated++;
  }
  fs.writeFileSync(sqlitePath, Buffer.from(db.export()));
  console.log('Healed Arabic names:', updated);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
