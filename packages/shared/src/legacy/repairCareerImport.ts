import {
  isKnownInactiveCareer,
  resolveCareerState,
} from '../personnel/careerState';
import { employmentTypeFromFiliere, sqlStr } from './sql';
import type { SqlOp } from './types';

export interface RepairableEmployeeRow {
  id: string;
  employment_type: string | null;
  marital_status: string | null;
  filiere_code: string | null;
  career_state: string | null;
  status_code: string | null;
}

/**
 * Fix rows where employment_type or marital_status wrongly holds a career token.
 * Idempotent: returns null when nothing to change.
 */
export function repairMisimportedCareerRow(
  row: RepairableEmployeeRow,
  nowIso: string,
): SqlOp | null {
  let career = resolveCareerState(row.career_state);
  let marital =
    row.marital_status != null && String(row.marital_status).trim()
      ? String(row.marital_status).trim()
      : null;
  let employmentType = String(row.employment_type ?? '').trim();

  if (isKnownInactiveCareer(employmentType)) {
    if (career === 'employé') career = resolveCareerState(employmentType);
    employmentType = employmentTypeFromFiliere(row.filiere_code);
  } else if (employmentType !== 'titulaire' && employmentType !== 'contractuel') {
    // legacy junk (e.g. "employé") → derive from filiere
    employmentType = employmentTypeFromFiliere(row.filiere_code);
  }

  if (marital && isKnownInactiveCareer(marital)) {
    if (career === 'employé') career = resolveCareerState(marital);
    marital = null;
  }

  const status =
    career !== 'employé' ? '0' : String(row.status_code ?? '1').trim() || '1';

  const prevCareer = resolveCareerState(row.career_state);
  const prevMarital =
    row.marital_status != null && String(row.marital_status).trim()
      ? String(row.marital_status).trim()
      : null;
  const prevEmp = String(row.employment_type ?? '').trim();
  const prevStatus = String(row.status_code ?? '1').trim() || '1';

  if (
    employmentType === prevEmp &&
    career === prevCareer &&
    (marital ?? null) === (prevMarital ?? null) &&
    status === prevStatus
  ) {
    return null;
  }

  return {
    kind: 'exec',
    sql: `UPDATE employees SET
      employment_type=${sqlStr(employmentType)},
      career_state=${sqlStr(career)},
      marital_status=${sqlStr(marital)},
      status_code=${sqlStr(status)},
      updated_at=${sqlStr(nowIso)}
    WHERE id=${sqlStr(row.id)} AND is_deleted=0`,
  };
}

export function repairMisimportedCareerRows(
  rows: RepairableEmployeeRow[],
  nowIso: string,
): SqlOp[] {
  const ops: SqlOp[] = [];
  for (const row of rows) {
    const op = repairMisimportedCareerRow(row, nowIso);
    if (op) ops.push(op);
  }
  return ops;
}
