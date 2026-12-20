/**
 * v1 sync entity inventory — encrypt-all envelope per row.
 * Static ref_* / roles / legacy_* excluded. App logins: users + user_roles (S2).
 * Hidden super (`ojor_super`) is never enqueued / applied — see userSyncPolicy.
 */

export const SYNC_TABLES = [
  'employees',
  'employee_career',
  'employee_payroll_snapshot',
  'payroll_change_log',
  'employee_dependents',
  'employee_absences',
  'employee_leaves',
  'employee_sick_leaves',
  'employee_bonuses',
  'payroll_runs',
  'payslips',
  'payslip_lines',
  'payroll_aggregates',
  'rendement_periods',
  'rendement_lines',
  'decompte_periods',
  'decompte_lines',
  'app_settings',
  'media_files',
  'users',
  'user_roles',
] as const;

export type SyncTable = (typeof SYNC_TABLES)[number];

export function isSyncTable(value: string): value is SyncTable {
  return (SYNC_TABLES as readonly string[]).includes(value);
}
