import migration001 from '../../../../packages/shared/db/migrations/001_init_schema.sql?raw';
import migration002 from '../../../../packages/shared/db/migrations/002_seed_statutory_payment.sql?raw';
import migration003 from '../../../../packages/shared/db/migrations/003_seed_from_paie_new.sql?raw';
import migration004 from '../../../../packages/shared/db/migrations/004_legacy_import_meta.sql?raw';
import migration005 from '../../../../packages/shared/db/migrations/005_seed_anonymized_sample.sql?raw';
import migration006 from '../../../../packages/shared/db/migrations/006_payslip_adjustments.sql?raw';
import migration007 from '../../../../packages/shared/db/migrations/007_rendement.sql?raw';
import migration008 from '../../../../packages/shared/db/migrations/008_family_dependents.sql?raw';
import migration009 from '../../../../packages/shared/db/migrations/009_org_header_settings.sql?raw';
import migration010 from '../../../../packages/shared/db/migrations/010_fix_service_ar_names.sql?raw';
import migration011 from '../../../../packages/shared/db/migrations/011_bank_ascii_export_settings.sql?raw';
import migration012 from '../../../../packages/shared/db/migrations/012_decomptes.sql?raw';
import migration013 from '../../../../packages/shared/db/migrations/013_attestation_seq.sql?raw';
import migration014 from '../../../../packages/shared/db/migrations/014_hr_leaves_career.sql?raw';
import migration015 from '../../../../packages/shared/db/migrations/015_sick_leaves.sql?raw';
import migration016 from '../../../../packages/shared/db/migrations/016_sync_outbox_envelope.sql?raw';
import migration017 from '../../../../packages/shared/db/migrations/017_sync_conflict_log.sql?raw';
import migration018 from '../../../../packages/shared/db/migrations/018_accountant_personnel_crud.sql?raw';
import migration019 from '../../../../packages/shared/db/migrations/019_tresor_dossier_settings.sql?raw';
import migration020 from '../../../../packages/shared/db/migrations/020_tresor_tx4_codes_hawala.sql?raw';
import migration021 from '../../../../packages/shared/db/migrations/021_monthly_ded_prior.sql?raw';
import migration022 from '../../../../packages/shared/db/migrations/022_tresor_contractuel_articles.sql?raw';
import migration023 from '../../../../packages/shared/db/migrations/023_tresor_article_ss.sql?raw';
import migration024 from '../../../../packages/shared/db/migrations/024_paradox_personnel_fields.sql?raw';
import migration025 from '../../../../packages/shared/db/migrations/025_tresor_portfolio_empty.sql?raw';
import migration026 from '../../../../packages/shared/db/migrations/026_payroll_snapshot.sql?raw';
import migration027 from '../../../../packages/shared/db/migrations/027_bank_sort_order.sql?raw';
import migration028 from '../../../../packages/shared/db/migrations/028_seed_bank_sort_order.sql?raw';
import migration029 from '../../../../packages/shared/db/migrations/029_fix_category_17_scale.sql?raw';
import migration030 from '../../../../packages/shared/db/migrations/030_career_poste_id.sql?raw';
import migration031 from '../../../../packages/shared/db/migrations/031_dependent_exclude_af.sql?raw';
import migration032 from '../../../../packages/shared/db/migrations/032_employee_regie.sql?raw';
import migration033 from '../../../../packages/shared/db/migrations/033_clean_grade_names.sql?raw';
import migration034 from '../../../../packages/shared/db/migrations/034_poste_superieur_hidden.sql?raw';
import migration035 from '../../../../packages/shared/db/migrations/035_hide_star_grade.sql?raw';
import { runMigrations, type MigrationFile, type SqlExecutor } from '@paie/shared';
import initSqlJs, { type Database as SqlJsDatabase, type SqlJsStatic } from 'sql.js';
import sqlWasmUrl from 'sql.js/dist/sql-wasm.wasm?url';

export const BUNDLED_MIGRATIONS: MigrationFile[] = [
  { version: 1, name: '001_init_schema', sql: migration001 },
  { version: 2, name: '002_seed_statutory_payment', sql: migration002 },
  { version: 3, name: '003_seed_from_paie_new', sql: migration003 },
  { version: 4, name: '004_legacy_import_meta', sql: migration004 },
  { version: 5, name: '005_seed_app_logins', sql: migration005 },
  { version: 6, name: '006_payslip_adjustments', sql: migration006 },
  { version: 7, name: '007_rendement', sql: migration007 },
  { version: 8, name: '008_family_dependents', sql: migration008 },
  { version: 9, name: '009_org_header_settings', sql: migration009 },
  { version: 10, name: '010_fix_service_ar_names', sql: migration010 },
  { version: 11, name: '011_bank_ascii_export_settings', sql: migration011 },
  { version: 12, name: '012_decomptes', sql: migration012 },
  { version: 13, name: '013_attestation_seq', sql: migration013 },
  { version: 14, name: '014_hr_leaves_career', sql: migration014 },
  { version: 15, name: '015_sick_leaves', sql: migration015 },
  { version: 16, name: '016_sync_outbox_envelope', sql: migration016 },
  { version: 17, name: '017_sync_conflict_log', sql: migration017 },
  { version: 18, name: '018_accountant_personnel_crud', sql: migration018 },
  { version: 19, name: '019_tresor_dossier_settings', sql: migration019 },
  { version: 20, name: '020_tresor_tx4_codes_hawala', sql: migration020 },
  { version: 21, name: '021_monthly_ded_prior', sql: migration021 },
  { version: 22, name: '022_tresor_contractuel_articles', sql: migration022 },
  { version: 23, name: '023_tresor_article_ss', sql: migration023 },
  { version: 24, name: '024_paradox_personnel_fields', sql: migration024 },
  { version: 25, name: '025_tresor_portfolio_empty', sql: migration025 },
  { version: 26, name: '026_payroll_snapshot', sql: migration026 },
  { version: 27, name: '027_bank_sort_order', sql: migration027 },
  { version: 28, name: '028_seed_bank_sort_order', sql: migration028 },
  { version: 29, name: '029_fix_category_17_scale', sql: migration029 },
  { version: 30, name: '030_career_poste_id', sql: migration030 },
  { version: 31, name: '031_dependent_exclude_af', sql: migration031 },
  { version: 32, name: '032_employee_regie', sql: migration032 },
  { version: 33, name: '033_clean_grade_names', sql: migration033 },
  { version: 34, name: '034_poste_superieur_hidden', sql: migration034 },
  { version: 35, name: '035_hide_star_grade', sql: migration035 },
];

export type DbBackend = 'tauri-sqlite' | 'sqljs';


type Row = Record<string, unknown>;

interface DbAdapter {
  backend: DbBackend;
  exec(sql: string): Promise<void>;
  run(sql: string, params?: unknown[]): Promise<void>;
  select<T extends Row>(sql: string, params?: unknown[]): Promise<T[]>;
}

let adapter: DbAdapter | null = null;
let openPromise: Promise<DbAdapter> | null = null;
let sqlJsModule: SqlJsStatic | null = null;
let sqlJsDb: SqlJsDatabase | null = null;

function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

function splitStatements(sql: string): string[] {
  const withoutLineComments = sql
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
      if (trimmed.length > 0) stmts.push(trimmed);
      current = '';
      continue;
    }
    current += ch;
  }
  const tail = current.trim();
  if (tail.length > 0) stmts.push(tail);
  return stmts;
}

function toJsonParams(params: unknown[]): unknown[] {
  return params.map((p) => (p === undefined ? null : p));
}

async function createTauriAdapter(): Promise<DbAdapter> {
  const { invoke } = await import('@tauri-apps/api/core');

  return {
    backend: 'tauri-sqlite',
    async exec(sql: string) {
      for (const stmt of splitStatements(sql)) {
        try {
          await invoke('db_exec', { sql: stmt });
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          if (/duplicate column/i.test(msg)) continue;
          if (/already exists/i.test(msg)) continue;
          throw e;
        }
      }
    },
    async run(sql: string, params: unknown[] = []) {
      await invoke('db_run', { sql, params: toJsonParams(params) });
    },
    async select<T extends Row>(sql: string, params: unknown[] = []) {
      return invoke<T[]>('db_select', { sql, params: toJsonParams(params) });
    },
  };
}

async function createSqlJsAdapter(): Promise<DbAdapter> {
  if (!sqlJsModule) {
    sqlJsModule = await initSqlJs({
      locateFile: () => sqlWasmUrl,
    });
  }
  if (!sqlJsDb) {
    sqlJsDb = new sqlJsModule.Database();
  }
  const database = sqlJsDb;

  return {
    backend: 'sqljs',
    async exec(sql: string) {
      for (const stmt of splitStatements(sql)) {
        try {
          database.exec(stmt);
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          if (/duplicate column/i.test(msg)) continue;
          if (/already exists/i.test(msg)) continue;
          throw e;
        }
      }
    },
    async run(sql: string, params: unknown[] = []) {
      database.run(sql, params as never[]);
    },
    async select<T extends Row>(sql: string, params: unknown[] = []) {
      const stmt = database.prepare(sql);
      stmt.bind(params as never[]);
      const rows: T[] = [];
      while (stmt.step()) {
        rows.push(stmt.getAsObject() as T);
      }
      stmt.free();
      return rows;
    },
  };
}

function createExecutor(db: DbAdapter): SqlExecutor {
  return {
    async exec(sql: string) {
      await db.exec(sql);
    },
    async getAppliedVersions() {
      try {
        const rows = await db.select<{ version: number }>(
          'SELECT version FROM schema_migrations ORDER BY version',
        );
        return rows.map((r) => Number(r.version));
      } catch {
        return [];
      }
    },
    async markApplied(version: number, name: string) {
      await db.exec(
        `INSERT OR IGNORE INTO schema_migrations (version, name, applied_at) VALUES (${version}, '${name.replace(/'/g, "''")}', datetime('now'))`,
      );
    },
  };
}

/**
 * Open local DB and apply pending migrations.
 * - Tauri: SQLCipher file + OS keyring
 * - Browser: in-memory sql.js
 */
export async function openLocalDb(): Promise<DbAdapter> {
  if (adapter) return adapter;
  if (openPromise) return openPromise;

  openPromise = (async () => {
    const db = isTauri() ? await createTauriAdapter() : await createSqlJsAdapter();
    const result = await runMigrations(createExecutor(db), BUNDLED_MIGRATIONS);
    console.info(`[OjorDesk] backend=${db.backend}; migrations applied:`, result.applied);
    adapter = db;
    return db;
  })().finally(() => {
    openPromise = null;
  });

  return openPromise;
}

export function getDbBackend(): DbBackend | null {
  return adapter?.backend ?? null;
}

export async function queryAll<T extends Row = Row>(
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  const db = await openLocalDb();
  return db.select<T>(sql, params);
}

export async function execSql(sql: string): Promise<void> {
  const db = await openLocalDb();
  await db.exec(sql);
}

export async function runSql(sql: string, params: unknown[] = []): Promise<void> {
  const db = await openLocalDb();
  await db.run(sql, params);
}
