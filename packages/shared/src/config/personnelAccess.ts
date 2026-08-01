/**
 * Personnel CRUD access from roles + opt-in accountant flag (app_settings).
 */

export function parseAppSettingBool(raw: string | null | undefined): boolean {
  if (raw == null || raw === '') return false;
  return ['1', 'true', 'yes', 'on'].includes(raw.trim().toLowerCase());
}

/** admin|personnel always; accountant only when flag is on (default off). */
export function canEditPersonnel(
  roles: readonly string[],
  accountantCanEdit: boolean,
): boolean {
  if (roles.includes('admin') || roles.includes('personnel')) return true;
  if (roles.includes('accountant') && accountantCanEdit) return true;
  return false;
}
