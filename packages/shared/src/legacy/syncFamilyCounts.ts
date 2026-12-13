/**
 * Sync employees.children_count / children_over_10 from dependent birth dates
 * (Paie_old: AF = under 22; majoration = ≥10 and &lt;22).
 */
import {
  countChildrenForAf,
  countChildrenForMajoration,
} from '../payroll/engine';
import { sqlStr } from './sql';
import type { SqlOp } from './types';

export interface FamilyCountEmployeeRow {
  id: string;
}

export interface FamilyCountDependentRow {
  employee_id: string;
  birth_date: string | null;
  relation_type?: string | null;
}

export function buildFamilyCountSyncOps(
  employees: FamilyCountEmployeeRow[],
  dependents: FamilyCountDependentRow[],
  nowIso: string,
  asOf: Date = new Date(),
): SqlOp[] {
  const birthsByEmp = new Map<string, string[]>();
  for (const d of dependents) {
    const rel = (d.relation_type ?? 'child').toLowerCase();
    if (rel && rel !== 'child' && rel !== 'enfant') continue;
    const list = birthsByEmp.get(d.employee_id) ?? [];
    if (d.birth_date) list.push(d.birth_date);
    birthsByEmp.set(d.employee_id, list);
  }

  const ops: SqlOp[] = [];
  for (const e of employees) {
    const births = birthsByEmp.get(e.id) ?? [];
    const children = countChildrenForAf(births, asOf);
    const over10 = countChildrenForMajoration(births, asOf);
    ops.push({
      kind: 'exec',
      sql: `UPDATE employees SET
        children_count=${children},
        children_over_10=${over10},
        updated_at=${sqlStr(nowIso)},
        is_synced=0
      WHERE id=${sqlStr(e.id)} AND is_deleted=0`,
    });
  }
  return ops;
}
