import { mapDependent } from './mapDependent';
import { mapEmployee } from './mapEmployee';
import {
  buildCareerSeparationEvents,
  mapCareerSeparationEvent,
} from './mapCareerEvents';
import { mapPayslip } from './mapPayslip';
import { repairMisimportedCareerRows, type RepairableEmployeeRow } from './repairCareerImport';
import {
  syncCareerIndicesFromScaleRows,
  type HealableCareerRow,
} from './healCareerIndices';
import type { CategoryScaleRow } from '../payroll/categoryScale';
import { PAIE_TABLE_PRIORITY } from './payslipColumns';
import { legacyPk } from './hash';
import { sqlStr } from './sql';
import {
  emptyStats,
  type IdMapEntry,
  type ImportMode,
  type ImportStats,
  type LegacyDemissionRow,
  type LegacyEnfantRow,
  type LegacyPaieRow,
  type LegacyPersonnelRow,
  type LegacyRetraiteRow,
  type MapContext,
  type SqlOp,
} from './types';
export interface LegacyBundle {
  personnel: LegacyPersonnelRow[];
  enfants: LegacyEnfantRow[];
  /** Already deduped by (id_employe, annee, mois) with table priority applied */
  paie: LegacyPaieRow[];
  retraites?: LegacyRetraiteRow[];
  demissions?: LegacyDemissionRow[];
}

export interface ApplyHooks {
  exec: (sql: string) => void | Promise<void>;
  loadMap: () =>
    | Map<string, IdMapEntry>
    | Promise<Map<string, IdMapEntry>>;
  /** key = entity_type:legacy_pk */
  ctxExtras: Omit<MapContext, 'getMappedId' | 'getMapHash' | 'nowIso'>;
  nowIso?: () => string;
  /** Optional: load employees after pull to repair mis-mapped career fields */
  loadEmployeesForRepair?: () =>
    | RepairableEmployeeRow[]
    | Promise<RepairableEmployeeRow[]>;
  /** Optional: heal NULL career indices from ref_category_scale */
  loadCareersForIndexHeal?: () =>
    | { careers: HealableCareerRow[]; scales: CategoryScaleRow[] }
    | Promise<{ careers: HealableCareerRow[]; scales: CategoryScaleRow[] }>;
}

function mapKey(entityType: string, legacyPk: string): string {
  return `${entityType}:${legacyPk}`;
}

/**
 * Deduplicate payslip rows: prefer t_paie_2023 > t_paie_2022 > t_paie.
 * Input rows must include `_source_table` optional field.
 */
export function dedupePaieRows(
  rows: Array<LegacyPaieRow & { _source_table?: string }>,
): LegacyPaieRow[] {
  const priority = new Map(PAIE_TABLE_PRIORITY.map((t, i) => [t, i]));
  const best = new Map<string, LegacyPaieRow & { _source_table?: string; _prio?: number }>();
  for (const row of rows) {
    const emp = legacyPk(row.id_employe);
    const y = String(row.annee ?? '').trim();
    const m = String(row.mois ?? '').trim();
    const k = `${emp}:${y}:${m}`;
    const prio = priority.get(row._source_table as (typeof PAIE_TABLE_PRIORITY)[number]) ?? 99;
    const prev = best.get(k);
    if (!prev || prio < (prev._prio ?? 99)) {
      best.set(k, { ...row, _prio: prio });
    }
  }
  return [...best.values()];
}

export async function applyLegacyBundle(
  bundle: LegacyBundle,
  hooks: ApplyHooks,
  _mode: ImportMode,
): Promise<ImportStats> {
  const stats = emptyStats();
  const map = await hooks.loadMap();
  const nowIso = hooks.nowIso ?? (() => new Date().toISOString());

  const ctx: MapContext = {
    ...hooks.ctxExtras,
    nowIso,
    getMappedId: (entityType, legacyPk) => map.get(mapKey(entityType, legacyPk))?.new_id,
    getMapHash: (entityType, legacyPk) => map.get(mapKey(entityType, legacyPk))?.content_hash,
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
      const result = await mapEmployee(row, ctx);
      await runOps(result.ops);
      if (result.action === 'insert') stats.employeesInserted++;
      else if (result.action === 'update') stats.employeesUpdated++;
      else stats.employeesSkipped++;
    } catch (e) {
      stats.errors.push(`employee ${row.id}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  for (const row of bundle.enfants) {
    try {
      const result = mapDependent(row, ctx);
      await runOps(result.ops);
      if (result.action === 'insert') stats.dependentsInserted++;
      else if (result.action === 'update') stats.dependentsUpdated++;
      else stats.dependentsSkipped++;
    } catch (e) {
      stats.errors.push(`enfant ${row.id}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  const careerEvents = buildCareerSeparationEvents(
    bundle.retraites ?? [],
    bundle.demissions ?? [],
  );
  for (const event of careerEvents) {
    try {
      const result = mapCareerSeparationEvent(event, ctx);
      if (result.applied) {
        await runOps(result.ops);
        stats.careerEventsApplied++;
      }
    } catch (e) {
      stats.errors.push(
        `career ${event.kind} ${event.legacyEmployeePk}: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }

  for (const row of bundle.paie) {
    try {
      const beforeRuns = [...map.keys()].filter((k) => k.startsWith('payroll_run:')).length;
      const result = await mapPayslip(row, ctx);
      await runOps(result.ops);
      const afterRuns = [...map.keys()].filter((k) => k.startsWith('payroll_run:')).length;
      if (afterRuns > beforeRuns) stats.runsInserted += afterRuns - beforeRuns;
      if (result.action === 'insert') {
        stats.payslipsInserted++;
        stats.linesInserted += result.ops.filter(
          (o) => o.kind === 'exec' && o.sql.includes('payslip_lines'),
        ).length;
      } else if (result.action === 'update') {
        stats.payslipsUpdated++;
      } else {
        stats.payslipsSkipped++;
      }
    } catch (e) {
      stats.errors.push(`paie ${row.id}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  if (hooks.loadEmployeesForRepair) {
    try {
      const rows = await hooks.loadEmployeesForRepair();
      const repairOps = repairMisimportedCareerRows(rows, nowIso());
      await runOps(repairOps);
      stats.careerRepaired = repairOps.length;
    } catch (e) {
      stats.errors.push(`career repair: ${e instanceof Error ? e.message : String(e)}`);
    }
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

  return stats;
}

/** Dev/demo encoding: reversible marker (legacy import / browser fallback). Prefer v1 AES in app. */
export function encodeDevField(plain: string): string {
  if (typeof Buffer !== 'undefined') {
    return `dev:${Buffer.from(plain, 'utf8').toString('base64')}`;
  }
  const bytes = new TextEncoder().encode(plain);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!);
  return `dev:${btoa(bin)}`;
}

/** Decode `dev:` marker or return as-is (does not decrypt `v1.`). */
export function decodeDevField(enc: string | null | undefined): string {
  if (enc == null || enc === '') return '';
  if (!enc.startsWith('dev:')) return enc;
  try {
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(enc.slice(4), 'base64').toString('utf8');
    }
    return atob(enc.slice(4));
  } catch {
    return enc;
  }
}
