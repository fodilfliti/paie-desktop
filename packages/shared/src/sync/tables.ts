/**
 * v1 sync entity inventory — encrypt-all envelope per row.
 * Static ref_* / users / legacy_* excluded (see STRATEGY P5 plan).
 */

export const SYNC_TABLES = [
  'employees',
  'employee_career',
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
] as const;

export type SyncTable = (typeof SYNC_TABLES)[number];

export function isSyncTable(value: string): value is SyncTable {
  return (SYNC_TABLES as readonly string[]).includes(value);
}
