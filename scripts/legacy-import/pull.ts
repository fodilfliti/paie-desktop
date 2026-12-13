/**
 * Legacy SQL Server → OjorDesk SQLite import CLI (sqlcmd fetch).
 *
 *   npx tsx scripts/legacy-import/pull.ts --mode full|incremental [--sqlite path] [--anonymize] [--limit N]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import initSqlJs, { type Database } from 'sql.js';
import {
  applyLegacyBundle,
  buildBankResolvers,
  type IdMapEntry,
  type ImportMode,
} from '../../packages/shared/src/legacy/index.ts';
import { createCliEncodeField } from './encodeFieldForCli.ts';
import { fetchLegacyViaSqlcmd } from './fetchSqlcmd.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const MIG_DIR = path.join(ROOT, 'packages/shared/db/migrations');

function arg(name: string, fallback?: string): string | undefined {
  const i = process.argv.indexOf(name);
  if (i >= 0 && process.argv[i + 1]) return process.argv[i + 1];
  return fallback;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(name);
}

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
      } else {
        inSingle = false;
      }
      continue;
    }
    if (ch === ';' && !inSingle) {
      const trimmed = current.trim();
      if (trimmed) stmts.push(trimmed);
      current = '';
      continue;
    }
    current += ch;
  }
  const tail = current.trim();
  if (tail) stmts.push(tail);
  return stmts;
}

async function openSqlite(dbPath: string, throughVersion: number): Promise<Database> {
  const SQL = await initSqlJs({
    locateFile: () => path.join(ROOT, 'node_modules/sql.js/dist/sql-wasm.wasm'),
  });
  const db = fs.existsSync(dbPath)
    ? new SQL.Database(fs.readFileSync(dbPath))
    : new SQL.Database();
  const files = [
    '001_init_schema.sql',
    '002_seed_statutory_payment.sql',
    '003_seed_from_paie_new.sql',
    '004_legacy_import_meta.sql',
    '005_seed_anonymized_sample.sql',
  ].slice(0, throughVersion);
  for (const f of files) {
    const p = path.join(MIG_DIR, f);
    if (!fs.existsSync(p)) continue;
    for (const stmt of splitStatements(fs.readFileSync(p, 'utf8'))) {
      try {
        db.run(stmt);
      } catch (e) {
        // ignore duplicate migration noise on reopen
        if (!String(e).includes('already exists')) {
          /* continue for IF NOT EXISTS */
        }
      }
    }
  }
  return db;
}

function saveSqlite(db: Database, dbPath: string) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  fs.writeFileSync(dbPath, Buffer.from(db.export()));
}

function buildResolvers(db: Database) {
  const gradeByName = new Map<string, string>();
  const gradeRows = db.exec('SELECT id, name_ar, name_fr, code FROM ref_grade');
  if (gradeRows[0]) {
    for (const row of gradeRows[0].values) {
      const [id, ar, fr, code] = row as string[];
      if (ar) gradeByName.set(String(ar).trim(), id);
      if (fr) gradeByName.set(String(fr).trim(), id);
      if (code) gradeByName.set(String(code).trim(), id);
    }
  }
  const serviceByName = new Map<string, string>();
  const svc = db.exec('SELECT id, name_ar, name_fr FROM ref_service');
  if (svc[0]) {
    for (const row of svc[0].values) {
      const [id, ar, fr] = row as string[];
      if (ar) serviceByName.set(String(ar).trim().toLowerCase(), id);
      if (fr) serviceByName.set(String(fr).trim().toLowerCase(), id);
    }
  }
  const banks = db.exec(
    'SELECT id, code, abr_fr, abr_ar, legacy_code, payment_method_id FROM ref_bank',
  );
  const bankRows: {
    id: string;
    code: string | null;
    abr_fr: string | null;
    abr_ar: string | null;
    legacy_code: string | null;
    payment_method_id: string | null;
  }[] = [];
  if (banks[0]) {
    for (const row of banks[0].values) {
      const [id, code, abr, abrAr, legacy, pm] = row as (string | null)[];
      bankRows.push({
        id: id!,
        code,
        abr_fr: abr,
        abr_ar: abrAr,
        legacy_code: legacy,
        payment_method_id: pm,
      });
    }
  }
  const bankResolvers = buildBankResolvers(bankRows);

  return {
    resolveGradeId: (label: string | null | undefined) =>
      label ? (gradeByName.get(label.trim()) ?? null) : null,
    resolveServiceId: (label: string | null | undefined) =>
      label ? (serviceByName.get(label.trim().toLowerCase()) ?? null) : null,
    resolveBankId: bankResolvers.resolveBankId,
    resolvePaymentMethodId: bankResolvers.resolvePaymentMethodId,
  };
}

function loadMap(db: Database): Map<string, IdMapEntry> {
  const map = new Map<string, IdMapEntry>();
  try {
    const res = db.exec(
      'SELECT entity_type, legacy_pk, new_id, content_hash FROM legacy_id_map WHERE is_deleted=0',
    );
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
  } catch {
    /* missing */
  }
  return map;
}

export async function runPull(opts: {
  mode: ImportMode;
  sqlitePath: string;
  anonymize: boolean;
  limitEmployees?: number;
  throughMigration?: number;
}) {
  const throughMigration = opts.throughMigration ?? 4;
  const db = await openSqlite(opts.sqlitePath, throughMigration);
  const resolvers = buildResolvers(db);
  const bundle = fetchLegacyViaSqlcmd({ limitEmployees: opts.limitEmployees });
  const runId = crypto.randomUUID();
  const started = new Date().toISOString();
  db.run(
    `INSERT INTO legacy_import_runs (id, mode, status, started_at, finished_at, stats_json, error_text, created_at, updated_at, is_deleted, is_synced)
     VALUES (?, ?, 'running', ?, NULL, NULL, NULL, ?, ?, 0, 0)`,
    [runId, opts.mode, started, started, started],
  );

  const stats = await applyLegacyBundle(
    bundle,
    {
      exec: (s) => {
        db.run(s);
      },
      loadMap: () => loadMap(db),
      ctxExtras: {
        ...resolvers,
        encodeField: await createCliEncodeField(),
        anonymize: opts.anonymize,
      },
      loadEmployeesForRepair: () => {
        const res = db.exec(
          `SELECT id, employment_type, marital_status, filiere_code, career_state, status_code
           FROM employees WHERE is_deleted=0`,
        );
        if (!res[0]) return [];
        const cols = res[0].columns;
        return res[0].values.map((vals) => {
          const obj: Record<string, string | null> = {};
          cols.forEach((c, i) => {
            obj[c] = vals[i] == null ? null : String(vals[i]);
          });
          return obj as unknown as {
            id: string;
            employment_type: string | null;
            marital_status: string | null;
            filiere_code: string | null;
            career_state: string | null;
            status_code: string | null;
          };
        });
      },
    },
    opts.mode,
  );

  const finished = new Date().toISOString();
  db.run(
    `UPDATE legacy_import_runs SET status=?, finished_at=?, stats_json=?, updated_at=? WHERE id=?`,
    [
      stats.errors.length ? 'completed_with_errors' : 'completed',
      finished,
      JSON.stringify(stats),
      finished,
      runId,
    ],
  );

  saveSqlite(db, opts.sqlitePath);
  return { stats, count: bundle };
}

async function main() {
  const { isBddImportAllowed } = await import('../../packages/shared/src/config/bddImport.ts');
  if (!isBddImportAllowed()) {
    console.error(
      'BDD import disabled. Enable with: npm run ojor -- env set --allow-bdd-import on',
    );
    process.exit(1);
  }
  const mode = (arg('--mode', 'incremental') as ImportMode) || 'incremental';
  const sqlitePath = arg('--sqlite') || path.join(ROOT, '.data', 'ojordesk-import.db');
  const anonymize = hasFlag('--anonymize');
  const limit = arg('--limit');
  console.log({ mode, sqlitePath, anonymize, limit });
  const result = await runPull({
    mode,
    sqlitePath,
    anonymize,
    limitEmployees: limit ? Number(limit) : undefined,
  });
  console.log('Done', result.stats);
  console.log('Fetched', {
    personnel: result.count.personnel.length,
    enfants: result.count.enfants.length,
    paie: result.count.paie.length,
    retraites: result.count.retraites?.length ?? 0,
    demissions: result.count.demissions?.length ?? 0,
  });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
