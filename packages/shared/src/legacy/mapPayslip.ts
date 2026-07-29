import { contentHash, legacyPk } from './hash';
import { PAYSLIP_ADJ_COLUMNS, PAYSLIP_COLUMNS } from './payslipColumns';
import { newUuidFromLegacy, parseIntSafe, parseMoney, parseMonth, sqlNum, sqlStr } from './sql';
import type { LegacyPaieRow, MapContext, MapResult, SqlOp } from './types';

function runKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

function adjFromLegacy(raw: LegacyPaieRow): {
  absence_days: number;
  mutuelle_da: number;
  oeuvre_social_da: number;
  other_deduction_da: number;
} {
  return {
    absence_days: Math.max(0, parseMoney(raw[PAYSLIP_ADJ_COLUMNS.absenceDays])),
    mutuelle_da: Math.max(0, parseMoney(raw[PAYSLIP_ADJ_COLUMNS.mutuelle])),
    oeuvre_social_da: Math.max(0, parseMoney(raw[PAYSLIP_ADJ_COLUMNS.oeuvreSocial])),
    other_deduction_da: Math.max(0, parseMoney(raw[PAYSLIP_ADJ_COLUMNS.otherDeduction])),
  };
}

export async function mapPayslip(raw: LegacyPaieRow, ctx: MapContext): Promise<MapResult> {
  const pk = legacyPk(raw.id);
  const empLegacy = legacyPk(raw.id_employe);
  const year = parseIntSafe(raw.annee);
  const month = parseMonth(raw.mois);
  if (!pk || !empLegacy || year == null || month == null) {
    return { ops: [], action: 'skip' };
  }

  const employeeId = ctx.getMappedId('employee', empLegacy);
  if (!employeeId) return { ops: [], action: 'skip' };

  const adj = adjFromLegacy(raw);
  const hash = contentHash({
    id_employe: empLegacy,
    annee: year,
    mois: month,
    sb: raw.sb,
    s_brut: raw.s_brut,
    s_net: raw.s_net,
    irg: raw.irg,
    sc: raw.sc,
    note: raw.note,
    nbr_j_prel: raw.nbr_j_prel,
    somme_j_prel: raw.somme_j_prel,
    mutuel: raw.mutuel,
    oeuvre_social: raw.oeuvre_social,
    autre_prelv: raw.autre_prelv,
  });

  const slipLegacyKey = `${empLegacy}:${year}:${month}`;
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
    runId = newUuidFromLegacy('run', rk);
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

  const payslipId = existingId ?? newUuidFromLegacy('slip', slipLegacyKey);
  const headers: Record<string, string | null> = {
    base_salary_enc: null,
    iep_enc: null,
    gross_enc: null,
    ss_enc: null,
    taxable_enc: null,
    irg_enc: null,
    net_enc: null,
  };

  const lineOps: SqlOp[] = [];
  for (const col of PAYSLIP_COLUMNS) {
    const amount = parseMoney(raw[col.legacyColumn]);
    if (amount === 0 && col.code !== 'NET' && col.code !== 'GROSS' && col.code !== 'BASE') {
      continue;
    }
    const enc = await ctx.encodeField(String(amount));
    if (col.headerField) headers[col.headerField] = enc;
    if (col.code === 'GROSS' || col.code === 'TAXABLE' || col.code === 'NET') {
      // header-only aggregates (avoid double-counting in lines UI optional)
      // still store as lines for transparency
    }
    const lineId = newUuidFromLegacy('pline', `${slipLegacyKey}:${col.code}`);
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

  const note = raw.note != null ? Number(raw.note) : null;

  if (!existingId) {
    ops.push({
      kind: 'exec',
      sql: `INSERT INTO payslips (
        id, run_id, employee_id, base_salary_enc, iep_enc, gross_enc, ss_enc,
        taxable_enc, irg_enc, net_enc, note_rendement,
        absence_days, mutuelle_da, oeuvre_social_da, other_deduction_da,
        created_at, updated_at, is_deleted, is_synced
      ) VALUES (
        ${sqlStr(payslipId)}, ${sqlStr(runId)}, ${sqlStr(employeeId)},
        ${sqlStr(headers.base_salary_enc)}, ${sqlStr(headers.iep_enc)}, ${sqlStr(headers.gross_enc)},
        ${sqlStr(headers.ss_enc)}, ${sqlStr(headers.taxable_enc)}, ${sqlStr(headers.irg_enc)},
        ${sqlStr(headers.net_enc)}, ${sqlNum(note)},
        ${adj.absence_days}, ${adj.mutuelle_da}, ${adj.oeuvre_social_da}, ${adj.other_deduction_da},
        ${sqlStr(now)}, ${sqlStr(now)}, 0, 0
      )`,
    });
  } else {
    ops.push({
      kind: 'exec',
      sql: `DELETE FROM payslip_lines WHERE payslip_id=${sqlStr(payslipId)}`,
    });
    ops.push({
      kind: 'exec',
      sql: `UPDATE payslips SET
        base_salary_enc=${sqlStr(headers.base_salary_enc)}, iep_enc=${sqlStr(headers.iep_enc)},
        gross_enc=${sqlStr(headers.gross_enc)}, ss_enc=${sqlStr(headers.ss_enc)},
        taxable_enc=${sqlStr(headers.taxable_enc)}, irg_enc=${sqlStr(headers.irg_enc)},
        net_enc=${sqlStr(headers.net_enc)}, note_rendement=${sqlNum(note)},
        absence_days=${adj.absence_days}, mutuelle_da=${adj.mutuelle_da},
        oeuvre_social_da=${adj.oeuvre_social_da}, other_deduction_da=${adj.other_deduction_da},
        updated_at=${sqlStr(now)}
      WHERE id=${sqlStr(payslipId)}`,
    });
  }

  ops.push(...lineOps);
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
