/**
 * App-login sync policy: which usernames stay local-only (never leave this PC).
 * Default: hidden super admin `ojor_super`. Override with env hidden username on desktop.
 */

export const DEFAULT_LOCAL_ONLY_USERNAMES = ['ojor_super'] as const;

export function isLocalOnlyUsername(
  username: string | null | undefined,
  localOnlyNames: readonly string[] = DEFAULT_LOCAL_ONLY_USERNAMES,
): boolean {
  const u = (username ?? '').trim().toLowerCase();
  if (!u) return false;
  return localOnlyNames.some((n) => n.trim().toLowerCase() === u);
}
