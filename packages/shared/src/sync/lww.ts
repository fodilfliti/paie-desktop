/**
 * Record-level last-writer-wins on ISO-8601 `updated_at` strings.
 * Equal timestamps: accept remote (idempotent upsert).
 */

export function compareUpdatedAt(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/** Whether remote should replace local state. */
export function shouldAcceptRemote(
  localUpdatedAt: string | null | undefined,
  remoteUpdatedAt: string,
): boolean {
  if (!localUpdatedAt) return true;
  return compareUpdatedAt(remoteUpdatedAt, localUpdatedAt) >= 0;
}

/** Whether an incoming push should replace the stored server row. */
export function shouldAcceptPush(
  storedUpdatedAt: string | null | undefined,
  incomingUpdatedAt: string,
): boolean {
  return shouldAcceptRemote(storedUpdatedAt, incomingUpdatedAt);
}
