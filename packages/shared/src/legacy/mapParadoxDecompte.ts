import {
  parseSettlementMoisAnnee,
  suggestSettlementNet,
} from '../payroll/settlementDecompte';
import { contentHash, legacyPk } from './hash';
import type { ParadoxDecompteRow } from './paradoxTypes';
import { newUuidFromLegacy, parseMoney, sqlStr } from './sql';
import type { MapContext, MapResult, SqlOp } from './types';

function str(v: unknown): string | null {
  if (v == null) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
}

export function mapParadoxDecompte(raw: ParadoxDecompteRow, ctx: MapContext): MapResult {
  const cle = legacyPk(raw.Cle);
  const mat = legacyPk(str(raw.MATRICULE));
  const mois = parseSettlementMoisAnnee(String(raw.MOIS_ANNEE ?? ''));
  if (!cle || !mat || !mois) return { ops: [], action: 'skip' };

  const employeeId = ctx.getMappedId('employee', mat);
  if (!employeeId) return { ops: [], action: 'skip' };

  const { year, month } = mois;
  const periodKey = `${year}-${String(month).padStart(2, '0')}`;
  const hash = contentHash({
    Cle: cle,
    MATRICULE: mat,
    MOIS_ANNEE: raw.MOIS_ANNEE,
    BASE: raw.BASE,
    MONTANT: raw.MONTANT,
    IRG: raw.IRG,
    IFR: raw.IFR,
    SS: raw.SS,
  });

  // Reuse payslip_line entity slot? Use payslip_line map key with prefix — extend map type via string cast
  const mapType = 'payslip_line' as const;
  const lineMapPk = `decompte:${cle}`;
  const existingId = ctx.getMappedId(mapType, lineMapPk);
  const existingHash = ctx.getMapHash(mapType, lineMapPk);
  if (existingId && existingHash === hash) {
    return { ops: [], action: 'skip', newId: existingId };
  }

  const now = ctx.nowIso();
  const ops: SqlOp[] = [];
  let periodId = ctx.getMappedId('payroll_run', `dec:${periodKey}`);
  if (!periodId) {
    periodId = newUuidFromLegacy('px-dec-per', periodKey);
    ops.push({
      kind: 'exec',
      sql: `INSERT OR IGNORE INTO decompte_periods (
        id, year, month, status, created_at, updated_at, is_deleted, is_synced
      ) VALUES (
        ${sqlStr(periodId)}, ${year}, ${month}, 'imported',
        ${sqlStr(now)}, ${sqlStr(now)}, 0, 0
      )`,
    });
    ops.push({
      kind: 'upsert_map',
      entry: {
        entity_type: 'payroll_run',
        legacy_pk: `dec:${periodKey}`,
        new_id: periodId,
        content_hash: contentHash({ year, month, kind: 'decompte' }),
      },
    });
  }

  const base = parseMoney(raw.BASE);
  const irg = parseMoney(raw.IRG);
  const montant = parseMoney(raw.MONTANT);
  const ifr = parseMoney(raw.IFR);
  const ss = parseMoney(raw.SS);
  const net = suggestSettlementNet({ montant, irg, ss, ifr });
  const lineId = existingId ?? newUuidFromLegacy('px-dec-line', cle);

  if (!existingId) {
    ops.push({
      kind: 'exec',
      sql: `INSERT INTO decompte_lines (
        id, period_id, employee_id, base, irg, montant, ifr, ss, net, note,
        created_at, updated_at, is_deleted, is_synced
      ) VALUES (
        ${sqlStr(lineId)}, ${sqlStr(periodId)}, ${sqlStr(employeeId)},
        ${base}, ${irg}, ${montant}, ${ifr}, ${ss}, ${net}, NULL,
        ${sqlStr(now)}, ${sqlStr(now)}, 0, 0
      )`,
    });
  } else {
    ops.push({
      kind: 'exec',
      sql: `UPDATE decompte_lines SET
        period_id=${sqlStr(periodId)}, employee_id=${sqlStr(employeeId)},
        base=${base}, irg=${irg}, montant=${montant}, ifr=${ifr}, ss=${ss}, net=${net},
        updated_at=${sqlStr(now)}
      WHERE id=${sqlStr(lineId)}`,
    });
  }

  ops.push({
    kind: 'upsert_map',
    entry: {
      entity_type: mapType,
      legacy_pk: lineMapPk,
      new_id: lineId,
      content_hash: hash,
    },
  });

  return {
    ops,
    action: existingId ? 'update' : 'insert',
    newId: lineId,
  };
}
