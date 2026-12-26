import { parseSettlementMoisAnnee } from '../payroll/settlementDecompte';
import { contentHash, legacyPk } from './hash';
import { PARADOX_PAYSLIP_COLUMNS, PARADOX_PRI_COLUMNS } from './paradoxPayslipColumns';
import type { ParadoxPaieRow } from './paradoxTypes';
import { newUuidFromLegacy, parseIntSafe, parseMoney, sqlStr } from './sql';
import type { MapContext, MapResult, SqlOp } from './types';

function runKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

function str(v: unknown): string | null {
  if (v == null) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
}

export async function mapParadoxPayslip(
  raw: ParadoxPaieRow,
  ctx: MapContext,
): Promise<MapResult> {
  const mat = legacyPk(str(raw.MATRICULE));
  const mois = parseSettlementMoisAnnee(String(raw.MOIS_ANNEE ?? ''));
  if (!mat || !mois) return { ops: [], action: 'skip' };

  const employeeId = ctx.getMappedId('employee', mat);
  if (!employeeId) return { ops: [], action: 'skip' };

  const { year, month } = mois;
  const slipLegacyKey = `${mat}:${year}:${month}`;
  const hash = contentHash({
    MATRICULE: mat,
    MOIS_ANNEE: raw.MOIS_ANNEE,
    BASE: raw.BASE,
    BRUT: raw.BRUT,
    NET: raw.NET,
    IRG: raw.IRG,
    SS: raw.SS,
    INDICE: raw.INDICE,
    RETENUES: raw.RETENUES,
    SOLIDARITE: raw.SOLIDARITE,
  });

  const existingId = ctx.getMappedId('payslip', slipLegacyKey);
  const existingHash = ctx.getMapHash('payslip', slipLegacyKey);
  if (existingId && existingHash === hash) {
    return { ops: [], action: 'skip', newId: existingId };
  }

  const now = ctx.nowIso();
  const ops: SqlOp[] = [];
  const rk = runKey(year, month);
  let runId = ctx.getMappedId('payroll_run', rk);
  if (!runId) {
    runId = newUuidFromLegacy('px-run', rk);
    ops.push({
      kind: 'exec',
      sql: `INSERT OR IGNORE INTO payroll_runs (
        id, year, month, status, created_at, updated_at, is_deleted, is_synced
      ) VALUES (
        ${sqlStr(runId)}, ${year}, ${month}, 'imported',
        ${sqlStr(now)}, ${sqlStr(now)}, 0, 0
      )`,
    });
    ops.push({
      kind: 'upsert_map',
      entry: {
        entity_type: 'payroll_run',
        legacy_pk: rk,
        new_id: runId,
        content_hash: contentHash({ year, month }),
      },
    });
  }

  const payslipId = existingId ?? newUuidFromLegacy('px-slip', slipLegacyKey);
  const headers: Record<string, string | null> = {
    base_salary_enc: null,
    iep_enc: null,
    gross_enc: null,
    ss_enc: null,
    taxable_enc: null,
    irg_enc: null,
    net_enc: null,
  };

  const allCols = [...PARADOX_PAYSLIP_COLUMNS, ...PARADOX_PRI_COLUMNS];
  const lineOps: SqlOp[] = [];
  for (const col of allCols) {
    const amount = parseMoney(raw[col.legacyColumn]);
    const isHeaderCore =
      col.code === 'NET' || col.code === 'GROSS' || col.code === 'BASE' || col.code === 'IEP';
    if (amount === 0 && !isHeaderCore) continue;
    const enc = await ctx.encodeField(String(amount));
    if (col.headerField) headers[col.headerField] = enc;
    const lineId = newUuidFromLegacy('px-pline', `${slipLegacyKey}:${col.code}`);
    lineOps.push({
      kind: 'exec',
      sql: `INSERT OR REPLACE INTO payslip_lines (
        id, payslip_id, line_kind, allowance_type_id, code, label_ar, label_fr,
        amount_enc, sort_order, created_at, updated_at, is_deleted, is_synced
      ) VALUES (
        ${sqlStr(lineId)}, ${sqlStr(payslipId)}, ${sqlStr(col.kind)}, NULL,
        ${sqlStr(col.code)}, ${sqlStr(col.label_ar)}, ${sqlStr(col.label_fr)},
        ${sqlStr(enc)}, ${col.sort_order}, ${sqlStr(now)}, ${sqlStr(now)}, 0, 0
      )`,
    });
  }

  const mutuelle = Math.max(0, parseMoney(raw.MUTUELLE));
  const oeuvre = Math.max(0, parseMoney(raw.RETENUES_OS));
  // Paradox RETENUES is absence days (smallint, 0–30), not a dinar deduction.
  // SOLIDARITE is the monthly money amount shown as اقتطاع ش.
  const absenceDays = Math.min(30, Math.max(0, Math.round(parseMoney(raw.RETENUES))));
  const otherDed = Math.max(0, parseMoney(raw.SOLIDARITE));

  if (!existingId) {
    ops.push({
      kind: 'exec',
      sql: `INSERT INTO payslips (
        id, run_id, employee_id,
        base_salary_enc, iep_enc, gross_enc, ss_enc, taxable_enc, irg_enc, net_enc,
        note_rendement, absence_days, mutuelle_da, oeuvre_social_da, other_deduction_da,
        created_at, updated_at, is_deleted, is_synced
      ) VALUES (
        ${sqlStr(payslipId)}, ${sqlStr(runId)}, ${sqlStr(employeeId)},
        ${sqlStr(headers.base_salary_enc)}, ${sqlStr(headers.iep_enc)},
        ${sqlStr(headers.gross_enc)}, ${sqlStr(headers.ss_enc)},
        ${sqlStr(headers.taxable_enc)}, ${sqlStr(headers.irg_enc)}, ${sqlStr(headers.net_enc)},
        NULL, ${absenceDays}, ${mutuelle}, ${oeuvre}, ${otherDed},
        ${sqlStr(now)}, ${sqlStr(now)}, 0, 0
      )`,
    });
  } else {
    ops.push({
      kind: 'exec',
      sql: `UPDATE payslips SET
        run_id=${sqlStr(runId)},
        base_salary_enc=${sqlStr(headers.base_salary_enc)}, iep_enc=${sqlStr(headers.iep_enc)},
        gross_enc=${sqlStr(headers.gross_enc)}, ss_enc=${sqlStr(headers.ss_enc)},
        taxable_enc=${sqlStr(headers.taxable_enc)}, irg_enc=${sqlStr(headers.irg_enc)},
        net_enc=${sqlStr(headers.net_enc)},
        absence_days=${absenceDays}, mutuelle_da=${mutuelle}, oeuvre_social_da=${oeuvre}, other_deduction_da=${otherDed},
        updated_at=${sqlStr(now)}
      WHERE id=${sqlStr(payslipId)}`,
    });
    ops.push({
      kind: 'exec',
      sql: `DELETE FROM payslip_lines WHERE payslip_id=${sqlStr(payslipId)}`,
    });
  }
  ops.push(...lineOps);

  // Do NOT copy INDICE / NBRE_IEP onto career (stale degree on old slips).
  // Do NOT copy ICR onto career here either: any historical ICR would stick
  // forever because months with ICR=0 never clear it. Poste is synced once
  // after all slips from the **latest** month only (healCareerPoste).

  ops.push({
    kind: 'upsert_map',
    entry: {
      entity_type: 'payslip',
      legacy_pk: slipLegacyKey,
      new_id: payslipId,
      content_hash: hash,
    },
  });

  return {
    ops,
    action: existingId ? 'update' : 'insert',
    newId: payslipId,
  };
}

/** Prefer elements over historique for same matricule+MOIS_ANNEE. */
export function dedupeParadoxPaieRows(rows: ParadoxPaieRow[]): ParadoxPaieRow[] {
  const best = new Map<string, ParadoxPaieRow & { _prio?: number }>();
  for (const row of rows) {
    const mat = legacyPk(str(row.MATRICULE));
    const mois = String(row.MOIS_ANNEE ?? '').trim();
    if (!mat || !mois) continue;
    const k = `${mat}:${mois}`;
    const prio = row._source === 'elements' ? 0 : 1;
    const prev = best.get(k);
    if (!prev || prio < (prev._prio ?? 99)) {
      best.set(k, { ...row, _prio: prio });
    }
  }
  return [...best.values()];
}
