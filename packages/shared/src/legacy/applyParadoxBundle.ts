import { mapParadoxDecompte } from './mapParadoxDecompte';
import { mapParadoxDependent } from './mapParadoxDependent';
import { mapParadoxEmployee } from './mapParadoxEmployee';
import { dedupeParadoxPaieRows, mapParadoxPayslip } from './mapParadoxPayslip';
import {
  syncCareerIndicesFromScaleRows,
  type HealableCareerRow,
} from './healCareerIndices';
import {
  buildCareerPosteSyncOps,
  buildContractIepSyncOps,
  buildRegieSyncOps,
} from './healCareerPoste';
import { resolveParadoxBankSeed, type ParadoxBankSeedLike } from './paradoxBankMap';
import {
  emptyParadoxStats,
  type ParadoxBundle,
  type ParadoxImportStats,
} from './paradoxTypes';
import { isPlaceholderGradeName } from '../personnel/placeholderGrade';
import { newUuidFromLegacy, sqlStr } from './sql';
import { buildFamilyCountSyncOps } from './syncFamilyCounts';
import type { CategoryScaleRow } from '../payroll/categoryScale';
import type { IdMapEntry, MapContext, SqlOp } from './types';

export interface ParadoxApplyHooks {
  exec: (sql: string) => void | Promise<void>;
  loadMap: () => Map<string, IdMapEntry> | Promise<Map<string, IdMapEntry>>;
  ctxExtras: Omit<MapContext, 'getMappedId' | 'getMapHash' | 'nowIso'>;
  nowIso?: () => string;
  /** Seeded banks (with PM) used to alias Paradox CD_BANQUE codes. */
  seedBanks?: ParadoxBankSeedLike[];
  /** Sync base_index / echelon_index from ref_category_scale (درجة / رقم استدلالي). */
  loadCareersForIndexHeal?: () =>
    | { careers: HealableCareerRow[]; scales: CategoryScaleRow[] }
    | Promise<{ careers: HealableCareerRow[]; scales: CategoryScaleRow[] }>;
  /** Employees + dependents for AF / majoration age sync. */
  loadFamilyForCountSync?: () =>
    | {
        employees: { id: string }[];
        dependents: { employee_id: string; birth_date: string | null; relation_type?: string | null }[];
      }
    | Promise<{
        employees: { id: string }[];
        dependents: { employee_id: string; birth_date: string | null; relation_type?: string | null }[];
      }>;
  /** Mutable resolvers so stub refs become visible mid-import */
  registerGrade?: (code: string, id: string) => void;
  registerService?: (code: string, id: string) => void;
  registerBank?: (code: string, id: string) => void;
}

function mapKey(entityType: string, legacyPk: string): string {
  return `${entityType}:${legacyPk}`;
}

function str(v: unknown): string | null {
  if (v == null) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
}

async function ensureRefs(
  bundle: ParadoxBundle,
  hooks: ParadoxApplyHooks,
  map: Map<string, IdMapEntry>,
  now: string,
  stats: ParadoxImportStats,
): Promise<void> {
  const gradeCodes = new Set<string>();
  const serviceCodes = new Set<string>();
  const bankCodes = new Set<string>();
  for (const p of bundle.personnel) {
    const g = str(p.CD_GRADE);
    const s = str(p.CD_SERVICE);
    const b = str(p.CD_BANQUE);
    if (g) gradeCodes.add(g);
    if (s) serviceCodes.add(s);
    if (b) bankCodes.add(b);
  }
  for (const g of bundle.grades ?? []) {
    const c = str(g.CD_GRADE);
    if (c) gradeCodes.add(c);
  }
  for (const s of bundle.services ?? []) {
    const c = str(s.CD_SERVICE);
    if (c) serviceCodes.add(c);
  }
  for (const b of bundle.banks ?? []) {
    const c = str(b.CD_BANQUE);
    if (c) bankCodes.add(c);
  }

  const gradeName = (code: string) => {
    const row = (bundle.grades ?? []).find((x) => str(x.CD_GRADE) === code);
    return str(row?.GRADE) ?? `Grade ${code}`;
  };
  const serviceName = (code: string) => {
    const row = (bundle.services ?? []).find((x) => str(x.CD_SERVICE) === code);
    return str(row?.SERVICE) ?? `Service ${code}`;
  };
  const bankName = (code: string) => {
    const row = (bundle.banks ?? []).find((x) => str(x.CD_BANQUE) === code);
    return str(row?.BANQUE) ?? code;
  };

  for (const code of gradeCodes) {
    const name = gradeName(code);
    if (isPlaceholderGradeName(name)) continue;
    const existingId = hooks.ctxExtras.resolveGradeId(code);
    if (existingId) {
      // Refresh labels (fixes cp850 mojibake from earlier dumps)
      if (name && !name.startsWith('Grade ')) {
        await hooks.exec(
          `UPDATE ref_grade SET name_ar=${sqlStr(name)}, name_fr=${sqlStr(name)},
            updated_at=${sqlStr(now)}, is_synced=0
           WHERE id=${sqlStr(existingId)}`,
        );
      }
      hooks.registerGrade?.(code, existingId);
      continue;
    }
    const id = newUuidFromLegacy('px-grade', code);
    await hooks.exec(
      `INSERT OR IGNORE INTO ref_grade (
        id, code, name_ar, name_fr, created_at, updated_at, is_deleted, is_synced
      ) VALUES (
        ${sqlStr(id)}, ${sqlStr(code)}, ${sqlStr(name)}, ${sqlStr(name)},
        ${sqlStr(now)}, ${sqlStr(now)}, 0, 0
      )`,
    );
    hooks.registerGrade?.(code, id);
    stats.refsInserted++;
  }
  for (const code of serviceCodes) {
    const name = serviceName(code);
    const existingId =
      hooks.ctxExtras.resolveServiceId(code) ?? hooks.ctxExtras.resolveServiceId(name);
    if (existingId) {
      if (name && !name.startsWith('Service ')) {
        await hooks.exec(
          `UPDATE ref_service SET name_ar=${sqlStr(name)}, name_fr=${sqlStr(name)},
            updated_at=${sqlStr(now)}, is_synced=0
           WHERE id=${sqlStr(existingId)}`,
        );
      }
      hooks.registerService?.(code, existingId);
      continue;
    }
    // Same id as earlier imports: a stale (e.g. cp850-garbled) name never matches by
    // label, so refresh it on conflict instead of silently ignoring the row.
    const id = newUuidFromLegacy('px-svc', code);
    const refresh = !name.startsWith('Service ');
    await hooks.exec(
      `INSERT INTO ref_service (
        id, name_ar, name_fr, created_at, updated_at, is_deleted, is_synced
      ) VALUES (
        ${sqlStr(id)}, ${sqlStr(name)}, ${sqlStr(name)},
        ${sqlStr(now)}, ${sqlStr(now)}, 0, 0
      ) ON CONFLICT(id) DO ${
        refresh
          ? `UPDATE SET name_ar=excluded.name_ar, name_fr=excluded.name_fr,
              updated_at=excluded.updated_at, is_deleted=0, is_synced=0`
          : 'NOTHING'
      }`,
    );
    hooks.registerService?.(code, id);
    stats.refsInserted++;
  }
  // Prefer aliasing to seeded banks (CCP/TRESOR/…) over orphans with NULL PM.
  // Seed `legacy_code` follows Paie_new and must NOT drive Paradox CD_BANQUE.
  const seedBanks = hooks.seedBanks ?? [];
  for (const code of bankCodes) {
    const name = bankName(code);
    const seed = resolveParadoxBankSeed(code, name, seedBanks);
    if (seed) {
      hooks.registerBank?.(code, seed.id);
      continue;
    }
    const id = newUuidFromLegacy('px-bank', code);
    // Already registered to another bank (e.g. prior alias) — do not invent a stub.
    // Our own stub from an earlier import still gets its label refreshed below.
    const resolved = hooks.ctxExtras.resolveBankId(code);
    if (resolved && resolved !== id) continue;

    await hooks.exec(
      `INSERT INTO ref_bank (
        id, code, abr_fr, abr_ar, legacy_code, payment_method_id,
        created_at, updated_at, is_deleted, is_synced
      ) VALUES (
        ${sqlStr(id)}, ${sqlStr(code)}, ${sqlStr(name)}, ${sqlStr(name)}, ${sqlStr(code)}, NULL,
        ${sqlStr(now)}, ${sqlStr(now)}, 0, 0
      ) ON CONFLICT(id) DO UPDATE SET abr_fr=excluded.abr_fr, abr_ar=excluded.abr_ar,
        updated_at=excluded.updated_at, is_synced=0`,
    );
    if (resolved) continue;
    hooks.registerBank?.(code, id);
    stats.refsInserted++;
  }
  void map;
}

export async function applyParadoxBundle(
  bundle: ParadoxBundle,
  hooks: ParadoxApplyHooks,
): Promise<ParadoxImportStats> {
  const stats = emptyParadoxStats();
  const map = await hooks.loadMap();
  const nowIso = hooks.nowIso ?? (() => new Date().toISOString());
  const now = nowIso();

  await ensureRefs(bundle, hooks, map, now, stats);

  const serviceByCode = new Map<string, string>();
  for (const s of bundle.services ?? []) {
    const c = str(s.CD_SERVICE);
    const n = str(s.SERVICE);
    if (c && n) serviceByCode.set(c, n);
  }
  const fonctionByCode = new Map<string, string>();
  for (const f of bundle.fonctions ?? []) {
    const c = str(f.CD_FONCTION);
    const n = str(f.FONCTION);
    if (c && n) fonctionByCode.set(c, n);
  }
  const gradeByCode = new Map<string, string>();
  for (const g of bundle.grades ?? []) {
    const c = str(g.CD_GRADE);
    const n = str(g.GRADE);
    if (c && n) gradeByCode.set(c, n);
  }

  const ctx: MapContext = {
    ...hooks.ctxExtras,
    nowIso,
    getMappedId: (entityType, legacyPk) => map.get(mapKey(entityType, legacyPk))?.new_id,
    getMapHash: (entityType, legacyPk) => map.get(mapKey(entityType, legacyPk))?.content_hash,
    paradoxServiceLabel: (cd) => (cd ? (serviceByCode.get(cd) ?? null) : null),
    paradoxFonctionLabel: (cd) => (cd ? (fonctionByCode.get(cd) ?? null) : null),
    paradoxGradeLabel: (cd) => (cd ? (gradeByCode.get(cd) ?? null) : null),
  };

  const runOps = async (ops: SqlOp[]) => {
    for (const op of ops) {
      if (op.kind === 'exec') {
        await hooks.exec(op.sql);
      } else {
        const e = op.entry;
        const id = `map-${e.entity_type}-${e.legacy_pk}`.replace(/[^a-zA-Z0-9_-]/g, '_');
        const sql = `INSERT INTO legacy_id_map (
          id, entity_type, legacy_pk, new_id, content_hash, pulled_at, created_at, updated_at, is_deleted, is_synced
        ) VALUES (
          ${sqlStr(id)}, ${sqlStr(e.entity_type)}, ${sqlStr(e.legacy_pk)}, ${sqlStr(e.new_id)},
          ${sqlStr(e.content_hash)}, ${sqlStr(nowIso())}, ${sqlStr(nowIso())}, ${sqlStr(nowIso())}, 0, 0
        )
        ON CONFLICT(entity_type, legacy_pk) DO UPDATE SET
          new_id=excluded.new_id, content_hash=excluded.content_hash,
          pulled_at=excluded.pulled_at, updated_at=excluded.updated_at`;
        await hooks.exec(sql);
        map.set(mapKey(e.entity_type, e.legacy_pk), e);
      }
    }
  };

  for (const row of bundle.personnel) {
    try {
      const result = await mapParadoxEmployee(row, ctx);
      await runOps(result.ops);
      if (result.action === 'insert') stats.employeesInserted++;
      else if (result.action === 'update') stats.employeesUpdated++;
      else stats.employeesSkipped++;
    } catch (e) {
      stats.errors.push(
        `personnel ${row.MATRICULE}: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }

  for (const row of bundle.enfants) {
    try {
      const result = mapParadoxDependent(row, ctx);
      await runOps(result.ops);
      if (result.action === 'insert') stats.dependentsInserted++;
      else stats.dependentsSkipped++;
    } catch (e) {
      stats.errors.push(`enfant ${row.Cle}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  const paie = dedupeParadoxPaieRows(bundle.paie).sort((a, b) =>
    String(a.MOIS_ANNEE ?? '').localeCompare(String(b.MOIS_ANNEE ?? '')),
  );
  for (const row of paie) {
    try {
      const beforeRuns = [...map.keys()].filter((k) => k.startsWith('payroll_run:')).length;
      const result = await mapParadoxPayslip(row, ctx);
      await runOps(result.ops);
      const afterRuns = [...map.keys()].filter((k) => k.startsWith('payroll_run:')).length;
      if (afterRuns > beforeRuns) stats.runsInserted += afterRuns - beforeRuns;
      if (result.action === 'insert') {
        stats.payslipsInserted++;
        stats.linesInserted += result.ops.filter(
          (o) => o.kind === 'exec' && o.sql.includes('payslip_lines'),
        ).length;
      } else if (result.action === 'update') stats.payslipsUpdated++;
      else stats.payslipsSkipped++;
    } catch (e) {
      stats.errors.push(
        `paie ${row.MATRICULE}/${row.MOIS_ANNEE}: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }

  for (const row of bundle.decomptes) {
    try {
      const result = mapParadoxDecompte(row, ctx);
      await runOps(result.ops);
      if (result.action === 'insert' || result.action === 'update') stats.decomptesInserted++;
    } catch (e) {
      stats.errors.push(`decompte ${row.Cle}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  // Poste: latest slip ICR only (else CD_FONCTION, else null). Never keep old-year ICR.
  try {
    const posteOps = buildCareerPosteSyncOps(
      bundle.personnel,
      paie,
      (mat) => ctx.getMappedId('employee', mat),
      nowIso(),
    );
    await runOps(posteOps);
  } catch (e) {
    stats.errors.push(`career poste sync: ${e instanceof Error ? e.message : String(e)}`);
  }

  if (hooks.loadCareersForIndexHeal) {
    try {
      const { careers, scales } = await hooks.loadCareersForIndexHeal();
      const healOps = syncCareerIndicesFromScaleRows(careers, scales, nowIso());
      await runOps(healOps);
      stats.careerIndicesHealed = healOps.length;
    } catch (e) {
      stats.errors.push(`career indices heal: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  // Contractuels (échelon 99): IEP ‰ comes from the latest slip NBRE_IEP, not the grille.
  try {
    await runOps(
      buildContractIepSyncOps(
        bundle.personnel,
        paie,
        (mat) => ctx.getMappedId('employee', mat),
        nowIso(),
      ),
    );
  } catch (e) {
    stats.errors.push(`contract IEP sync: ${e instanceof Error ? e.message : String(e)}`);
  }

  // Régie (مسؤول الصندوق): latest slip VB_SP / SP.
  try {
    await runOps(
      buildRegieSyncOps(
        bundle.personnel,
        paie,
        (mat) => ctx.getMappedId('employee', mat),
        nowIso(),
      ),
    );
  } catch (e) {
    stats.errors.push(`regie sync: ${e instanceof Error ? e.message : String(e)}`);
  }

  if (hooks.loadFamilyForCountSync) {
    try {
      const { employees, dependents } = await hooks.loadFamilyForCountSync();
      const familyOps = buildFamilyCountSyncOps(employees, dependents, nowIso());
      await runOps(familyOps);
    } catch (e) {
      stats.errors.push(`family counts sync: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  return stats;
}
