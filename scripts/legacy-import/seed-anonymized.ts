/**
 * Generate 005_seed_anonymized_sample.sql from live personnel DB (anonymized).
 * Also seeds demo app users with scrypt password hashes.
 *
 *   npx tsx scripts/legacy-import/seed-anonymized.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import {
  applyLegacyBundle,
  type IdMapEntry,
} from '../../packages/shared/src/legacy/index.ts';
import { createCliEncodeField } from './encodeFieldForCli.ts';
import { fetchLegacyViaSqlcmd } from './fetchSqlcmd.ts';
import initSqlJs from 'sql.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const MIG_DIR = path.join(ROOT, 'packages/shared/db/migrations');
const OUT = path.join(MIG_DIR, '005_seed_anonymized_sample.sql');

function splitStatements(sqlText: string): string[] {
  const withoutLineComments = sqlText
    .split('\n')
    .map((line) => {
      let inSingle = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === "'" && !inSingle) inSingle = true;
        else if (ch === "'" && inSingle) {
          if (line[i + 1] === "'") {
            i++;
            continue;
          }
          inSingle = false;
        } else if (!inSingle && ch === '-' && line[i + 1] === '-') {
          return line.slice(0, i);
        }
      }
      return line;
    })
    .join('\n');
  const stmts: string[] = [];
  let current = '';
  let inSingle = false;
  for (let i = 0; i < withoutLineComments.length; i++) {
    const ch = withoutLineComments[i]!;
    if (ch === "'" && !inSingle) {
      inSingle = true;
      current += ch;
      continue;
    }
    if (ch === "'" && inSingle) {
      current += ch;
      if (withoutLineComments[i + 1] === "'") {
        current += "'";
        i++;
      } else inSingle = false;
      continue;
    }
    if (ch === ';' && !inSingle) {
      const t = current.trim();
      if (t) stmts.push(t);
      current = '';
      continue;
    }
    current += ch;
  }
  const tail = current.trim();
  if (tail) stmts.push(tail);
  return stmts;
}

function scryptHash(password: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 32);
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}

function esc(s: string): string {
  return `'${s.replace(/'/g, "''")}'`;
}

async function main() {
  const limit = Number(process.env.OJOR_SEED_EMPLOYEE_LIMIT || '15');
  const SQL = await initSqlJs({
    locateFile: () => path.join(ROOT, 'node_modules/sql.js/dist/sql-wasm.wasm'),
  });
  const db = new SQL.Database();
  for (const f of [
    '001_init_schema.sql',
    '002_seed_statutory_payment.sql',
    '003_seed_from_paie_new.sql',
    '004_legacy_import_meta.sql',
  ]) {
    for (const stmt of splitStatements(fs.readFileSync(path.join(MIG_DIR, f), 'utf8'))) {
      db.run(stmt);
    }
  }

  const gradeByName = new Map<string, string>();
  {
    const r = db.exec('SELECT id, name_ar, name_fr, code FROM ref_grade');
    if (r[0])
      for (const row of r[0].values) {
        const [id, ar, fr, code] = row as string[];
        if (ar) gradeByName.set(ar.trim(), id);
        if (fr) gradeByName.set(fr.trim(), id);
        if (code) gradeByName.set(code.trim(), id);
      }
  }
  const serviceByName = new Map<string, string>();
  {
    const r = db.exec('SELECT id, name_ar, name_fr FROM ref_service');
    if (r[0])
      for (const row of r[0].values) {
        const [id, ar, fr] = row as string[];
        if (ar) serviceByName.set(ar.trim().toLowerCase(), id);
        if (fr) serviceByName.set(fr.trim().toLowerCase(), id);
      }
  }
  const bankByCode = new Map<string, { bankId: string; pmId: string | null }>();
  {
    const r = db.exec('SELECT id, code, abr_fr, payment_method_id FROM ref_bank');
    if (r[0])
      for (const row of r[0].values) {
        const [id, code, abr, pm] = row as (string | null)[];
        if (code) bankByCode.set(String(code).toUpperCase(), { bankId: id!, pmId: pm });
        if (abr) bankByCode.set(String(abr).toUpperCase(), { bankId: id!, pmId: pm });
      }
  }

  const map = new Map<string, IdMapEntry>();
  const loadMap = () => map;
  // keep map in sync via apply hooks
  const recordedSql: string[] = [];

  const bundle = fetchLegacyViaSqlcmd({ limitEmployees: limit });
  const stats = await applyLegacyBundle(
    bundle,
    {
      exec: (s) => {
        db.run(s);
        recordedSql.push(s);
      },
      loadMap,
      ctxExtras: {
        resolveGradeId: (l) => (l ? (gradeByName.get(l.trim()) ?? null) : null),
        resolveServiceId: (l) =>
          l ? (serviceByName.get(l.trim().toLowerCase()) ?? null) : null,
        resolveBankId: (t) =>
          t ? (bankByCode.get(String(t).trim().toUpperCase())?.bankId ?? null) : null,
        resolvePaymentMethodId: (t) =>
          t ? (bankByCode.get(String(t).trim().toUpperCase())?.pmId ?? null) : null,
        encodeField: await createCliEncodeField(),
        anonymize: true,
      },
    },
    'full',
  );

  // Fix loadMap / upsert_map: applyBatch updates via SQL but our in-memory map
  // was not updated from upsert_map SQL. Re-read from DB.
  {
    const res = db.exec(
      'SELECT entity_type, legacy_pk, new_id, content_hash FROM legacy_id_map',
    );
    map.clear();
    if (res[0]) {
      for (const row of res[0].values) {
        const [entity_type, legacy_pk, new_id, content_hash] = row as string[];
        map.set(`${entity_type}:${legacy_pk}`, {
          entity_type: entity_type as IdMapEntry['entity_type'],
          legacy_pk,
          new_id,
          content_hash,
        });
      }
    }
  }

  const adminPass = process.env.OJOR_SEED_ADMIN_PASSWORD || 'CHANGE_ME_admin';
  const acctPass = process.env.OJOR_SEED_ACCOUNTANT_PASSWORD || 'CHANGE_ME_accountant';
  const persPass = process.env.OJOR_SEED_PERSONNEL_PASSWORD || 'CHANGE_ME_personnel';
  const hiddenUser = process.env.VITE_OJOR_HIDDEN_ADMIN_USERNAME || 'ojor_super';
  const hiddenPass =
    process.env.VITE_OJOR_HIDDEN_ADMIN_PASSWORD || 'CHANGE_ME_FIRST_BOOT_ONLY';

  const usersSql = [
    '-- Optional demo APP LOGIN accounts (RBAC) — not workers.',
    '-- Workers/employees come from anonymized t_personnel sample below.',
    '-- Change passwords after first login.',
    `INSERT OR IGNORE INTO users (id, username, password_hash, display_name, is_active, created_at, updated_at) VALUES`,
    `('u0000001-0000-4000-8000-000000000001', 'admin', ${esc(scryptHash(adminPass))}, 'Administrateur', 1, datetime('now'), datetime('now')),`,
    `('u0000001-0000-4000-8000-000000000002', 'accountant', ${esc(scryptHash(acctPass))}, 'Comptable', 1, datetime('now'), datetime('now')),`,
    `('u0000001-0000-4000-8000-000000000003', 'personnel', ${esc(scryptHash(persPass))}, 'Personnel / RH', 1, datetime('now'), datetime('now')),`,
    `('u0000001-0000-4000-8000-000000000099', ${esc(hiddenUser)}, ${esc(scryptHash(hiddenPass))}, 'Hidden Super Admin', 1, datetime('now'), datetime('now'));`,
    '',
    `INSERT OR IGNORE INTO user_roles (id, user_id, role_id, created_at, updated_at) VALUES`,
    `('ur000001-0000-4000-8000-000000000001', 'u0000001-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111101', datetime('now'), datetime('now')),`,
    `('ur000001-0000-4000-8000-000000000002', 'u0000001-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111102', datetime('now'), datetime('now')),`,
    `('ur000001-0000-4000-8000-000000000003', 'u0000001-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111103', datetime('now'), datetime('now')),`,
    `('ur000001-0000-4000-8000-000000000099', 'u0000001-0000-4000-8000-000000000099', '11111111-1111-4111-8111-111111111101', datetime('now'), datetime('now'));`,
  ];

  const header = [
    '-- Migration 005: anonymized WORKERS sample from SQL Server + optional demo app logins',
    '-- Generated by scripts/legacy-import/seed-anonymized.ts — do not put real PII here.',
    '-- "Users" in legacy terms = workers (employees). App logins are separate RBAC accounts.',
    `-- Stats: ${JSON.stringify(stats)}`,
    '',
    'PRAGMA foreign_keys = ON;',
    '',
    ...usersSql,
    '',
    '-- Anonymized workers (employees) + career + dependents + payslips',
    '',
  ];

  // Dump data tables from in-memory DB as INSERT OR IGNORE statements
  const tables = [
    'employees',
    'employee_career',
    'employee_dependents',
    'payroll_runs',
    'payslips',
    'payslip_lines',
    'legacy_id_map',
  ];
  const dataSql: string[] = [];
  for (const table of tables) {
    const info = db.exec(`PRAGMA table_info(${table})`);
    if (!info[0]) continue;
    const cols = info[0].values.map((v) => String(v[1]));
    const rows = db.exec(`SELECT * FROM ${table}`);
    if (!rows[0] || rows[0].values.length === 0) continue;
    dataSql.push(`-- ${table} (${rows[0].values.length} rows)`);
    for (const row of rows[0].values) {
      const vals = row.map((v) => {
        if (v === null || v === undefined) return 'NULL';
        if (typeof v === 'number') return String(v);
        return esc(String(v));
      });
      dataSql.push(
        `INSERT OR IGNORE INTO ${table} (${cols.join(', ')}) VALUES (${vals.join(', ')});`,
      );
    }
    dataSql.push('');
  }

  fs.writeFileSync(OUT, [...header, ...dataSql].join('\n'), 'utf8');
  console.log('Wrote', OUT);
  console.log('Stats', stats);
  console.log('Employees fetched', bundle.personnel.length, 'payslips', bundle.paie.length);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
