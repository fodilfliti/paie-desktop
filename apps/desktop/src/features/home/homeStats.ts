/**
 * Local SQLite aggregations for role home dashboards.
 */
import { APP_SETTING_KEYS } from '@paie/shared';
import { queryAll } from '../../db/client';
import { pickDefaultPayrollRun } from '../payroll/runPayrollReport';
import { countPendingOutbox } from '../sync/enqueue';
import { countUnreviewedConflicts } from '../sync/conflictLog';

function ymNow(): { year: number; month: number; today: string; since30: string } {
  const d = new Date();
  const year = d.getFullYear();
  const month = d.getMonth() + 1;
  const today = d.toISOString().slice(0, 10);
  const ago = new Date(d.getTime() - 30 * 24 * 60 * 60 * 1000);
  return { year, month, today, since30: ago.toISOString() };
}

export interface SharedHomeStats {
  activeWorkers: number;
  totalWorkers: number;
  pointValue: number | null;
}

export interface AdminHomeStats {
  deployMode: string;
  lastSyncAt: string | null;
  lastSyncError: string | null;
  pendingOutbox: number;
  unreadConflicts: number;
}

export interface AccountantHomeStats {
  activeWorkers: number;
  runsOpen: number;
  runsClosed: number;
  currentYear: number;
  currentMonth: number;
  payslipsThisMonth: number;
  missingPayslips: number;
  rendementOpen: number;
  accountantCanEditPersonnel: boolean;
}

export interface PersonnelHomeStats {
  activeWorkers: number;
  createdLast30d: number;
  absencesThisMonth: number;
  openLeaves: number;
  openSickLeaves: number;
}

export async function loadSharedHomeStats(): Promise<SharedHomeStats> {
  const active = await queryAll<{ n: number }>(
    `SELECT COUNT(*) AS n FROM employees WHERE is_deleted=0 AND IFNULL(status_code,'1')='1'`,
  );
  const total = await queryAll<{ n: number }>(
    `SELECT COUNT(*) AS n FROM employees WHERE is_deleted=0`,
  );
  const point = await queryAll<{ value_da: number }>(
    `SELECT value_da FROM ref_point_value WHERE is_deleted=0 ORDER BY effective_from DESC LIMIT 1`,
  );
  return {
    activeWorkers: Number(active[0]?.n ?? 0),
    totalWorkers: Number(total[0]?.n ?? 0),
    pointValue: point[0] ? Number(point[0].value_da) : null,
  };
}

export async function loadAdminHomeStats(): Promise<AdminHomeStats> {
  const rows = await queryAll<{ key: string; value_plain: string | null }>(
    `SELECT key, value_plain FROM app_settings
     WHERE key IN (?, ?, ?) AND is_deleted=0`,
    [
      APP_SETTING_KEYS.deployMode,
      APP_SETTING_KEYS.lastSyncAt,
      APP_SETTING_KEYS.lastSyncError,
    ],
  );
  const map = new Map(rows.map((r) => [r.key, r.value_plain]));
  let pendingOutbox = 0;
  let unreadConflicts = 0;
  try {
    pendingOutbox = await countPendingOutbox();
  } catch {
    pendingOutbox = 0;
  }
  try {
    unreadConflicts = await countUnreviewedConflicts();
  } catch {
    unreadConflicts = 0;
  }
  return {
    deployMode: map.get(APP_SETTING_KEYS.deployMode) ?? 'standalone',
    lastSyncAt: map.get(APP_SETTING_KEYS.lastSyncAt) ?? null,
    lastSyncError: map.get(APP_SETTING_KEYS.lastSyncError) ?? null,
    pendingOutbox,
    unreadConflicts,
  };
}

export async function loadAccountantHomeStats(
  accountantCanEditPersonnel: boolean,
): Promise<AccountantHomeStats> {
  const { year, month } = ymNow();
  const active = await queryAll<{ n: number }>(
    `SELECT COUNT(*) AS n FROM employees WHERE is_deleted=0 AND IFNULL(status_code,'1')='1'`,
  );
  const activeWorkers = Number(active[0]?.n ?? 0);
  const open = await queryAll<{ n: number }>(
    `SELECT COUNT(*) AS n FROM payroll_runs
     WHERE is_deleted=0 AND status NOT IN ('closed','imported')`,
  );
  const closed = await queryAll<{ n: number }>(
    `SELECT COUNT(*) AS n FROM payroll_runs
     WHERE is_deleted=0 AND status IN ('closed','imported')`,
  );
  const runs = await queryAll<{ id: string; year: number; month: number; status: string | null }>(
    `SELECT id, year, month, status FROM payroll_runs WHERE is_deleted=0
     ORDER BY year DESC, month DESC`,
  );
  const def = pickDefaultPayrollRun(runs);
  const currentYear = def ? Number(def.year) : year;
  const currentMonth = def ? Number(def.month) : month;
  let payslipsThisMonth = 0;
  if (def) {
    const slips = await queryAll<{ n: number }>(
      `SELECT COUNT(*) AS n FROM payslips WHERE run_id=? AND is_deleted=0`,
      [def.id],
    );
    payslipsThisMonth = Number(slips[0]?.n ?? 0);
  }
  const rendementOpen = await queryAll<{ n: number }>(
    `SELECT COUNT(*) AS n FROM rendement_periods
     WHERE is_deleted=0 AND status NOT IN ('closed')`,
  );
  return {
    activeWorkers,
    runsOpen: Number(open[0]?.n ?? 0),
    runsClosed: Number(closed[0]?.n ?? 0),
    currentYear,
    currentMonth,
    payslipsThisMonth,
    missingPayslips: Math.max(0, activeWorkers - payslipsThisMonth),
    rendementOpen: Number(rendementOpen[0]?.n ?? 0),
    accountantCanEditPersonnel,
  };
}

export async function loadPersonnelHomeStats(): Promise<PersonnelHomeStats> {
  const { year, month, today, since30 } = ymNow();
  const active = await queryAll<{ n: number }>(
    `SELECT COUNT(*) AS n FROM employees WHERE is_deleted=0 AND IFNULL(status_code,'1')='1'`,
  );
  const created = await queryAll<{ n: number }>(
    `SELECT COUNT(*) AS n FROM employees WHERE is_deleted=0 AND created_at >= ?`,
    [since30],
  );
  const absences = await queryAll<{ n: number }>(
    `SELECT COUNT(*) AS n FROM employee_absences
     WHERE is_deleted=0 AND year=? AND month=?`,
    [year, month],
  );
  const leaves = await queryAll<{ n: number }>(
    `SELECT COUNT(*) AS n FROM employee_leaves
     WHERE is_deleted=0 AND (date_to IS NULL OR date_to='' OR date_to >= ?)`,
    [today],
  );
  const sick = await queryAll<{ n: number }>(
    `SELECT COUNT(*) AS n FROM employee_sick_leaves
     WHERE is_deleted=0 AND (date_to IS NULL OR date_to='' OR date_to >= ?)`,
    [today],
  );
  return {
    activeWorkers: Number(active[0]?.n ?? 0),
    createdLast30d: Number(created[0]?.n ?? 0),
    absencesThisMonth: Number(absences[0]?.n ?? 0),
    openLeaves: Number(leaves[0]?.n ?? 0),
    openSickLeaves: Number(sick[0]?.n ?? 0),
  };
}
