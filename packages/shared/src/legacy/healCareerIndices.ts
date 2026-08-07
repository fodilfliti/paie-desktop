/**
 * Heal employee_career rows with NULL base_index / echelon_index from ref_category_scale.
 */
import {
  fillCareerIndicesFromScale,
  type CategoryScaleRow,
} from '../payroll/categoryScale';
import { sqlNum, sqlStr } from './sql';
import type { SqlOp } from './types';

export interface HealableCareerRow {
  id: string;
  category_no: number | null;
  echelon: number | null;
  base_index: number | null;
  echelon_index: number | null;
}

export function healNullCareerIndicesRow(
  row: HealableCareerRow,
  scaleByCategory: Map<number, CategoryScaleRow>,
  nowIso: string,
): SqlOp | null {
  if (row.base_index != null && row.echelon_index != null) return null;
  const cat = row.category_no;
  const scale = cat != null ? scaleByCategory.get(Number(cat)) : undefined;
  const filled = fillCareerIndicesFromScale(
    {
      base_index: row.base_index,
      echelon_index: row.echelon_index,
      category_no: row.category_no,
      echelon: row.echelon,
    },
    scale,
  );
  if (!filled.changed) return null;
  return {
    kind: 'exec',
    sql: `UPDATE employee_career SET
      base_index=${sqlNum(filled.base_index)},
      echelon_index=${sqlNum(filled.echelon_index)},
      updated_at=${sqlStr(nowIso)},
      is_synced=0
    WHERE id=${sqlStr(row.id)} AND is_deleted=0`,
  };
}

export function healNullCareerIndicesRows(
  rows: HealableCareerRow[],
  scales: CategoryScaleRow[],
  nowIso: string,
): SqlOp[] {
  const scaleByCategory = new Map(scales.map((s) => [Number(s.category_no), s]));
  const ops: SqlOp[] = [];
  for (const row of rows) {
    const op = healNullCareerIndicesRow(row, scaleByCategory, nowIso);
    if (op) ops.push(op);
  }
  return ops;
}
