/**
 * Single gate for Paradox + SQL Server BDD imports.
 * Env: OJOR_ALLOW_BDD_IMPORT / VITE_OJOR_ALLOW_BDD_IMPORT = 0|1|true|false|on|off
 * Default: allowed (true) when unset.
 */
export function parseAllowBddImport(raw: string | null | undefined, fallback = true): boolean {
  if (raw === undefined || raw === null || String(raw).trim() === '') return fallback;
  const v = String(raw).trim().toLowerCase();
  if (['0', 'false', 'no', 'off'].includes(v)) return false;
  if (['1', 'true', 'yes', 'on'].includes(v)) return true;
  return fallback;
}

export function isBddImportAllowed(
  env: Record<string, string | undefined> = typeof process !== 'undefined'
    ? (process.env as Record<string, string | undefined>)
    : {},
): boolean {
  const raw = env.OJOR_ALLOW_BDD_IMPORT ?? env.VITE_OJOR_ALLOW_BDD_IMPORT;
  return parseAllowBddImport(raw, true);
}
