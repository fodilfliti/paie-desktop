/**
 * After Paradox pull + archive list: drop archived workers from the **latest
 * imported** payroll month only (dossier / CCP = who is still paid).
 * Older imported months keep full Paradox history.
 */
import { sqlStr } from './sql';
import type { SqlOp } from './types';

const LATEST_IMPORTED = `(
  SELECT MAX(r2.year * 100 + r2.month)
  FROM payroll_runs r2
  WHERE r2.is_deleted=0 AND r2.status='imported'
)`;

const ARCHIVED_LATEST_SLIP_IDS = `
  SELECT p.id
  FROM payslips p
  JOIN payroll_runs r ON r.id = p.run_id AND r.is_deleted=0
  JOIN employees e ON e.id = p.employee_id AND e.is_deleted=0
  WHERE p.is_deleted=0
    AND IFNULL(e.status_code,'1')='0'
    AND r.status='imported'
    AND (r.year * 100 + r.month) = ${LATEST_IMPORTED}
`;

/**
 * Soft-delete payslips (+ lines) in the latest imported run
 * for employees with status_code='0'.
 */
export function buildExcludeArchivedFromLatestMonthOps(nowIso: string): SqlOp[] {
  const now = sqlStr(nowIso);
  // Nested SELECT so SQLite allows UPDATE of payslips while reading payslips.
  return [
    {
      kind: 'exec',
      sql: `UPDATE payslip_lines SET is_deleted=1, updated_at=${now}, is_synced=0
        WHERE is_deleted=0
          AND payslip_id IN (SELECT id FROM (${ARCHIVED_LATEST_SLIP_IDS}))`,
    },
    {
      kind: 'exec',
      sql: `UPDATE payslips SET is_deleted=1, updated_at=${now}, is_synced=0
        WHERE is_deleted=0
          AND id IN (SELECT id FROM (${ARCHIVED_LATEST_SLIP_IDS}))`,
    },
  ];
}
