/**
 * Client-side filter for worker grids (matricule + names), same idea as PersonnelListPage.
 */
export function matchesWorkerSearch(
  q: string,
  ...parts: Array<string | null | undefined>
): boolean {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  const blob = parts
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return blob.includes(s);
}
