/**
 * Paradox bddold JSONL → OjorDesk SQLite.
 *
 *   python scripts/paradox-import/dump_paradox.py
 *   npx tsx scripts/paradox-import/pull.ts --reset-domain confirm [--sqlite path] [--export-dir path]
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import initSqlJs, { type Database } from 'sql.js';
import {
  applyParadoxBundle,
  buildBankResolvers,
  buildExcludeArchivedFromLatestMonthOps,
  normalizeArchiveMatricule,
  uniqueNormalizedMatricules,
  type IdMapEntry,
  type ParadoxBundle,
  type ParadoxDecompteRow,
  type ParadoxEnfantRow,
  type ParadoxPaieRow,
  type ParadoxPersonnelRow,
  type ParadoxRefBankRow,
  type ParadoxRefFonctionRow,
  type ParadoxRefGradeRow,
  type ParadoxRefServiceRow,
  employeeIdsOnParadoxRosterService,
  planSqlPersonnelServiceOverlay,
  stripServiceTatweel,
} from '../../packages/shared/src/legacy/index.ts';
import { fetchSqlPersonnelServices } from '../legacy-import/fetchSqlPersonnelServices.ts';
import { MIGRATIONS } from '../../packages/shared/src/db/migrationsMeta.ts';
import { snapshotFromLiveSql } from '../../packages/shared/src/payroll/payData.ts';
import { createCliEncodeField } from '../legacy-import/encodeFieldForCli.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const MIG_DIR = path.join(ROOT, 'packages/shared/db/migrations');
const DEFAULT_EXPORT = path.join(ROOT, '.data', 'paradox-export');

function arg(name: string, fallback?: string): string | undefined {
  // Prefer --name=value (npm often eats bare --name as its own config)
  const eq = process.argv.find((a) => a.startsWith(`${name}=`));
  if (eq) return eq.slice(name.length + 1) || fallback;
  const i = process.argv.indexOf(name);
  if (i >= 0 && process.argv[i + 1] && !process.argv[i + 1]!.startsWith('--')) {
    return process.argv[i + 1];
  }
  return fallback;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(name) || process.argv.some((a) => a.startsWith(`${name}=`));
}

function defaultAppDb(): string {
  const appdata = process.env.APPDATA ?? path.join(os.homedir(), 'AppData', 'Roaming');
  return path.join(appdata, 'dz.wilaya.ojordesk', 'ojordesk.db');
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
      } else inSingle = false;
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

function readJsonl<T>(filePath: string): T[] {
  if (!fs.existsSync(filePath)) return [];
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/).filter(Boolean);
  return lines.map((line) => JSON.parse(line) as T);
}

async function openSqlite(dbPath: string): Promise<Database> {
  const SQL = await initSqlJs({
    locateFile: () => path.join(ROOT, 'node_modules/sql.js/dist/sql-wasm.wasm'),
  });
  const db = fs.existsSync(dbPath)
    ? new SQL.Database(fs.readFileSync(dbPath))
    : new SQL.Database();

  db.run(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL
  )`);
  const applied = new Set<number>();
  try {
    const res = db.exec('SELECT version FROM schema_migrations');
    if (res[0]) for (const row of res[0].values) applied.add(Number(row[0]));
  } catch {
    /* */
  }

  for (const m of MIGRATIONS) {
    if (applied.has(m.version)) continue;
    const p = path.join(MIG_DIR, m.file);
    if (!fs.existsSync(p)) continue;
    for (const stmt of splitStatements(fs.readFileSync(p, 'utf8'))) {
      try {
        db.run(stmt);
      } catch (e) {
        const msg = String(e);
        if (
          msg.includes('already exists') ||
          msg.includes('duplicate column') ||
          msg.includes('unique')
        ) {
          continue;
        }
        console.warn(`[mig ${m.version}]`, msg.slice(0, 120));
      }
    }
    db.run(`INSERT OR IGNORE INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)`, [
      m.version,
      m.name,
      new Date().toISOString(),
    ]);
  }
  return db;
}

function saveSqlite(db: Database, dbPath: string) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  fs.writeFileSync(dbPath, Buffer.from(db.export()));
}

function safetyCopy(dbPath: string) {
  if (!fs.existsSync(dbPath)) return;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dest = dbPath.replace(/\.db$/i, `.pre-paradox-${stamp}.db`);
  fs.copyFileSync(dbPath, dest);
  console.log('Safety copy:', dest);
}

function wipeDomain(db: Database) {
  const tables = [
    'payslip_lines',
    'payslips',
    'payroll_runs',
    'decompte_lines',
    'decompte_periods',
    'employee_dependents',
    'payroll_change_log',
    'employee_payroll_snapshot',
    'employee_career',
    'employee_absences',
    'employee_leaves',
    'employee_sick_leaves',
    'employees',
    'legacy_id_map',
    'legacy_import_runs',
  ];
  db.run('PRAGMA foreign_keys = OFF');
  for (const t of tables) {
    try {
      db.run(`DELETE FROM ${t}`);
    } catch {
      /* table may not exist */
    }
  }
  db.run('PRAGMA foreign_keys = ON');
  console.log('Domain tables wiped (users/app_settings kept)');
}

function buildMutableResolvers(db: Database) {
  const gradeByKey = new Map<string, string>();
  const serviceByKey = new Map<string, string>();
  const gradeRows = db.exec('SELECT id, name_ar, name_fr, code FROM ref_grade WHERE is_deleted=0');
  if (gradeRows[0]) {
    for (const row of gradeRows[0].values) {
      const [id, ar, fr, code] = row as (string | null)[];
      if (ar) gradeByKey.set(String(ar).trim(), id!);
      if (fr) gradeByKey.set(String(fr).trim(), id!);
      if (code) gradeByKey.set(String(code).trim(), id!);
    }
  }
  const svc = db.exec('SELECT id, name_ar, name_fr FROM ref_service WHERE is_deleted=0');
  if (svc[0]) {
    for (const row of svc[0].values) {
      const [id, ar, fr] = row as (string | null)[];
      if (ar) serviceByKey.set(String(ar).trim().toLowerCase(), id!);
      if (fr) serviceByKey.set(String(fr).trim().toLowerCase(), id!);
    }
  }
  const banks = db.exec(
    'SELECT id, code, abr_fr, abr_ar, legacy_code, payment_method_id FROM ref_bank WHERE is_deleted=0',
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
  let bankResolvers = buildBankResolvers(bankRows);
  const bankExtra = new Map<string, string>();
  const pmByBankId = new Map<string, string | null>();
  for (const b of bankRows) pmByBankId.set(b.id, b.payment_method_id);

  /** Seeded banks only (have a payment method) — used for Paradox CD_BANQUE aliasing. */
  const seedBanks = bankRows.filter((b) => b.payment_method_id);

  return {
    seedBanks,
    resolveGradeId: (label: string | null | undefined) =>
      label ? (gradeByKey.get(label.trim()) ?? null) : null,
    resolveServiceId: (label: string | null | undefined) =>
      label ? (serviceByKey.get(label.trim().toLowerCase()) ?? null) : null,
    resolveBankId: (t: string | null | undefined) =>
      (t ? bankExtra.get(t.trim()) : null) ?? bankResolvers.resolveBankId(t),
    resolvePaymentMethodId: (t: string | null | undefined) => {
      if (t) {
        const aliased = bankExtra.get(t.trim());
        if (aliased) {
          const pm = pmByBankId.get(aliased);
          if (pm != null) return pm;
        }
      }
      return bankResolvers.resolvePaymentMethodId(t);
    },
    registerGrade: (code: string, id: string) => {
      gradeByKey.set(code.trim(), id);
    },
    registerService: (code: string, id: string) => {
      serviceByKey.set(code.trim().toLowerCase(), id);
    },
    registerBank: (code: string, id: string) => {
      bankExtra.set(code.trim(), id);
      const seed = bankRows.find((b) => b.id === id);
      const pm = seed?.payment_method_id ?? pmByBankId.get(id) ?? null;
      pmByBankId.set(id, pm);
      bankRows.push({
        id,
        code,
        abr_fr: seed?.abr_fr ?? code,
        abr_ar: seed?.abr_ar ?? code,
        legacy_code: code,
        payment_method_id: pm,
      });
      bankResolvers = buildBankResolvers(bankRows);
    },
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
    /* */
  }
  return map;
}

function loadBundle(exportDir: string): ParadoxBundle {
  const hist = readJsonl<ParadoxPaieRow>(path.join(exportDir, 'historique_paie.jsonl')).map(
    (r) => ({ ...r, _source: 'historique' as const }),
  );
  const elem = readJsonl<ParadoxPaieRow>(path.join(exportDir, 'elements_paie.jsonl')).map((r) => ({
    ...r,
    _source: 'elements' as const,
  }));
  return {
    personnel: readJsonl<ParadoxPersonnelRow>(path.join(exportDir, 'personnel.jsonl')),
    enfants: readJsonl<ParadoxEnfantRow>(path.join(exportDir, 'enfants.jsonl')),
    paie: [...hist, ...elem],
    decomptes: readJsonl<ParadoxDecompteRow>(path.join(exportDir, 'decomptes.jsonl')),
    grades: readJsonl<ParadoxRefGradeRow>(path.join(exportDir, 'tb_grade.jsonl')),
    banks: readJsonl<ParadoxRefBankRow>(path.join(exportDir, 'tb_banque.jsonl')),
    services: readJsonl<ParadoxRefServiceRow>(path.join(exportDir, 'tb_service.jsonl')),
    fonctions: readJsonl<ParadoxRefFonctionRow>(path.join(exportDir, 'tb_fonction.jsonl')),
  };
}

async function main() {
  const { isBddImportAllowed } = await import('../../packages/shared/src/config/bddImport.ts');
  if (!isBddImportAllowed()) {
    console.error(
      'BDD import disabled. Enable with: npm run ojor -- env set --allow-bdd-import on',
    );
    process.exit(1);
  }
  const reset = arg('--reset-domain');
  if (reset !== undefined && reset !== 'confirm') {
    console.error('Refuse wipe: pass --reset-domain confirm');
    process.exit(1);
  }
  const doReset = reset === 'confirm';
  const sqlitePath = arg('--sqlite') || defaultAppDb();
  const exportDir = arg('--export-dir') || DEFAULT_EXPORT;
  const archiveListPath =
    arg('--archive-list') ||
    path.join(__dirname, 'archive-matricules-2026.txt');

  if (!fs.existsSync(path.join(exportDir, 'personnel.jsonl'))) {
    console.error('Missing export. Run: python scripts/paradox-import/dump_paradox.py');
    process.exit(1);
  }

  console.log({ sqlitePath, exportDir, doReset, archiveListPath });
  safetyCopy(sqlitePath);
  const db = await openSqlite(sqlitePath);
  if (doReset) wipeDomain(db);

  const resolvers = buildMutableResolvers(db);
  const bundle = loadBundle(exportDir);
  console.log('Loaded', {
    personnel: bundle.personnel.length,
    enfants: bundle.enfants.length,
    paie: bundle.paie.length,
    decomptes: bundle.decomptes.length,
  });

  const runId = crypto.randomUUID();
  const started = new Date().toISOString();
  try {
    db.run(
      `INSERT INTO legacy_import_runs (id, mode, status, started_at, finished_at, stats_json, error_text, created_at, updated_at, is_deleted, is_synced)
       VALUES (?, 'paradox_full', 'running', ?, NULL, NULL, NULL, ?, ?, 0, 0)`,
      [runId, started, started, started],
    );
  } catch {
    /* */
  }

  const encodeField = await createCliEncodeField();
  const stats = await applyParadoxBundle(bundle, {
    exec: (s) => {
      db.run(s);
    },
    loadMap: () => loadMap(db),
    seedBanks: resolvers.seedBanks,
    loadCareersForIndexHeal: () => {
      const careers: {
        id: string;
        category_no: number | null;
        echelon: number | null;
        base_index: number | null;
        echelon_index: number | null;
      }[] = [];
      const cRes = db.exec(
        `SELECT id, category_no, echelon, base_index, echelon_index
         FROM employee_career
         WHERE is_deleted=0`,
      );
      if (cRes[0]) {
        for (const row of cRes[0].values) {
          const [id, cat, ech, base, echIdx] = row as (string | number | null)[];
          careers.push({
            id: String(id),
            category_no: cat == null ? null : Number(cat),
            echelon: ech == null ? null : Number(ech),
            base_index: base == null ? null : Number(base),
            echelon_index: echIdx == null ? null : Number(echIdx),
          });
        }
      }
      const scales: {
        category_no: number;
        base_index: number;
        e1: number | null;
        e2: number | null;
        e3: number | null;
        e4: number | null;
        e5: number | null;
        e6: number | null;
        e7: number | null;
        e8: number | null;
        e9: number | null;
        e10: number | null;
        e11: number | null;
        e12: number | null;
      }[] = [];
      const sRes = db.exec(
        `SELECT category_no, base_index, e1, e2, e3, e4, e5, e6, e7, e8, e9, e10, e11, e12
         FROM ref_category_scale WHERE is_deleted=0`,
      );
      if (sRes[0]) {
        for (const row of sRes[0].values) {
          const [
            category_no,
            base_index,
            e1,
            e2,
            e3,
            e4,
            e5,
            e6,
            e7,
            e8,
            e9,
            e10,
            e11,
            e12,
          ] = row as (number | null)[];
          scales.push({
            category_no: Number(category_no),
            base_index: Number(base_index),
            e1: e1 == null ? null : Number(e1),
            e2: e2 == null ? null : Number(e2),
            e3: e3 == null ? null : Number(e3),
            e4: e4 == null ? null : Number(e4),
            e5: e5 == null ? null : Number(e5),
            e6: e6 == null ? null : Number(e6),
            e7: e7 == null ? null : Number(e7),
            e8: e8 == null ? null : Number(e8),
            e9: e9 == null ? null : Number(e9),
            e10: e10 == null ? null : Number(e10),
            e11: e11 == null ? null : Number(e11),
            e12: e12 == null ? null : Number(e12),
          });
        }
      }
      return { careers, scales };
    },
    loadFamilyForCountSync: () => {
      const employees: { id: string }[] = [];
      const eRes = db.exec(`SELECT id FROM employees WHERE is_deleted=0`);
      if (eRes[0]) {
        for (const row of eRes[0].values) employees.push({ id: String(row[0]) });
      }
      const dependents: {
        employee_id: string;
        birth_date: string | null;
        relation_type?: string | null;
      }[] = [];
      const dRes = db.exec(
        `SELECT employee_id, birth_date, relation_type FROM employee_dependents WHERE is_deleted=0`,
      );
      if (dRes[0]) {
        for (const row of dRes[0].values) {
          const [employee_id, birth_date, relation_type] = row as (string | null)[];
          dependents.push({
            employee_id: String(employee_id),
            birth_date: birth_date == null ? null : String(birth_date),
            relation_type: relation_type == null ? null : String(relation_type),
          });
        }
      }
      return { employees, dependents };
    },
    ctxExtras: {
      resolveGradeId: resolvers.resolveGradeId,
      resolveServiceId: resolvers.resolveServiceId,
      resolveBankId: resolvers.resolveBankId,
      resolvePaymentMethodId: resolvers.resolvePaymentMethodId,
      encodeField,
    },
    registerGrade: resolvers.registerGrade,
    registerService: resolvers.registerService,
    registerBank: resolvers.registerBank,
  });

  let archived = 0;
  let archiveMissing: string[] = [];
  if (fs.existsSync(archiveListPath)) {
    const rawMats = fs
      .readFileSync(archiveListPath, 'utf8')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'));
    const want = new Set(uniqueNormalizedMatricules(rawMats));
    const found = new Set<string>();
    const empRes = db.exec(`SELECT id, matricule, status_code FROM employees WHERE is_deleted=0`);
    const nowArchive = new Date().toISOString();
    if (empRes[0]) {
      for (const row of empRes[0].values) {
        const [id, matricule, status] = row as (string | null)[];
        const norm = normalizeArchiveMatricule(matricule);
        if (!norm || !want.has(norm)) continue;
        found.add(norm);
        if (String(status ?? '1') === '0') continue;
        db.run(
          `UPDATE employees SET status_code='0', updated_at=?, is_synced=0 WHERE id=?`,
          [nowArchive, String(id)],
        );
        archived += 1;
      }
    }
    archiveMissing = [...want].filter((m) => !found.has(m)).sort();
    console.log('Archive list', {
      listed: want.size,
      archived,
      alreadyArchivedOrSkipped: want.size - archived - archiveMissing.length,
      missingInDb: archiveMissing.length,
      missingSample: archiveMissing.slice(0, 10),
    });
  } else {
    console.warn('No archive list at', archiveListPath);
  }

  // Latest month only: remove archived workers' slips so dossier/CCP matches
  // current payroll roster (older months keep full Paradox history).
  const nowLatest = new Date().toISOString();
  let excludedArchivedLatest = 0;
  const beforeRes = db.exec(
    `SELECT COUNT(*) FROM payslips p
     JOIN payroll_runs r ON r.id=p.run_id AND r.is_deleted=0
     JOIN employees e ON e.id=p.employee_id AND e.is_deleted=0
     WHERE p.is_deleted=0 AND IFNULL(e.status_code,'1')='0'
       AND r.status='imported'
       AND (r.year*100+r.month)=(
         SELECT MAX(year*100+month) FROM payroll_runs
         WHERE is_deleted=0 AND status='imported'
       )`,
  );
  excludedArchivedLatest = Number(beforeRes[0]?.values?.[0]?.[0] ?? 0);
  for (const op of buildExcludeArchivedFromLatestMonthOps(nowLatest)) {
    if (op.kind === 'exec') db.run(op.sql);
  }
  if (excludedArchivedLatest > 0) {
    console.log('Excluded archived from latest month', {
      slipsRemoved: excludedArchivedLatest,
    });
  }

  // Paradox CD_SERVICE is المرسمين / متعاقدين. Real المصلحة is SQL personnel service_emp.
  try {
    const sqlRows = fetchSqlPersonnelServices();
    if (sqlRows.length === 0) {
      throw new Error('SQL personnel returned no service rows');
    }
    const empRes = db.exec(
      `SELECT e.id, e.last_name_ar, e.first_name_ar, e.last_name_fr, e.first_name_fr,
              e.cnas_number, s.name_ar AS service_label
       FROM employees e
       LEFT JOIN ref_service s ON s.id = e.service_id AND s.is_deleted = 0
       WHERE e.is_deleted = 0`,
    );
    const employees = (empRes[0]?.values ?? []).map((row) => {
      const [id, lastAr, firstAr, lastFr, firstFr, cnas, serviceLabel] = row as (string | null)[];
      return {
        id: String(id),
        last_name_ar: lastAr,
        first_name_ar: firstAr,
        last_name_fr: lastFr,
        first_name_fr: firstFr,
        cnas_number: cnas,
        service_label: serviceLabel,
      };
    });
    const plan = planSqlPersonnelServiceOverlay(employees, sqlRows);
    const overlayedIds = new Set(plan.map((p) => p.employeeId));
    const clearIds = employeeIdsOnParadoxRosterService(employees, overlayedIds);
    const serviceIdByLabel = new Map<string, string>();
    const svcRes = db.exec(`SELECT id, name_ar, name_fr FROM ref_service WHERE is_deleted=0`);
    if (svcRes[0]) {
      for (const row of svcRes[0].values) {
        const [id, ar, fr] = row as (string | null)[];
        if (ar) serviceIdByLabel.set(stripServiceTatweel(ar), String(id));
        if (fr) serviceIdByLabel.set(stripServiceTatweel(fr), String(id));
      }
    }
    const nowSvc = new Date().toISOString();
    let overlayed = 0;
    for (const item of plan) {
      const serviceId = serviceIdByLabel.get(item.serviceLabel);
      if (!serviceId) continue;
      db.run(`UPDATE employees SET service_id=?, updated_at=?, is_synced=0 WHERE id=?`, [
        serviceId,
        nowSvc,
        item.employeeId,
      ]);
      overlayed += 1;
    }
    for (const id of clearIds) {
      db.run(`UPDATE employees SET service_id=NULL, updated_at=?, is_synced=0 WHERE id=?`, [
        nowSvc,
        id,
      ]);
    }
    console.log('Office service overlay from SQL personnel', {
      sqlRows: sqlRows.length,
      overlayed,
      clearedRoster: clearIds.length,
    });
  } catch (err) {
    console.warn(
      'Office service overlay skipped (SQL personnel unavailable). المصلحة may still show Paradox roster buckets.',
      err instanceof Error ? err.message : err,
    );
  }

  // Confirmed payroll snapshot = freshly imported Paradox data (otherwise every imported
  // worker would look like a pending RH change, or payroll would read stale snapshots).
  {
    const snapNow = new Date().toISOString();
    db.run(snapshotFromLiveSql('1=1', 'overwrite'), ['paradox-import', snapNow, snapNow, snapNow]);
    const snapCount = Number(
      db.exec(`SELECT COUNT(*) FROM employee_payroll_snapshot WHERE is_deleted=0`)[0]?.values?.[0]?.[0] ?? 0,
    );
    console.log('Payroll snapshots rebuilt from import', { snapshots: snapCount });
  }

  const finished = new Date().toISOString();
  const statsWithArchive = {
    ...stats,
    archivedFromList: archived,
    archiveMissing,
    excludedArchivedFromLatestMonth: excludedArchivedLatest,
  };
  try {
    db.run(
      `UPDATE legacy_import_runs SET status=?, finished_at=?, stats_json=?, updated_at=? WHERE id=?`,
      [
        stats.errors.length ? 'completed_with_errors' : 'completed',
        finished,
        JSON.stringify(statsWithArchive),
        finished,
        runId,
      ],
    );
  } catch {
    /* */
  }

  saveSqlite(db, sqlitePath);
  console.log('Done', statsWithArchive);
  if (stats.errors.length) {
    console.log('First errors', stats.errors.slice(0, 15));
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
