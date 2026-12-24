/**
 * Poste supérieur selection. Several postes share the same points, so a career row
 * stores the chosen `poste_superieur_id` next to `poste_superieur_index` (points, used by pay).
 */

export interface PosteOption {
  id: string;
  points: number;
  scale_code: string;
}

/**
 * Dropdown value for a career row: the stored poste when it still matches the points,
 * otherwise a points-based guess (rows saved before the id existed). `__pts:N` = no poste
 * in the reference list has these points.
 */
export function resolvePosteId(
  postes: readonly PosteOption[],
  points: number | null | undefined,
  storedId: string | null | undefined,
  preferScale?: 'ancienne' | 'current',
): string {
  if (points == null || points === 0) return '';
  if (storedId) {
    const stored = postes.find((p) => p.id === storedId);
    if (stored && stored.points === points) return stored.id;
  }
  const candidates = postes.filter((p) => p.points === points);
  if (!candidates.length) return `__pts:${points}`;
  if (preferScale) {
    const byScale = candidates.find((p) => p.scale_code === preferScale);
    if (byScale) return byScale.id;
  }
  return candidates[0]!.id;
}

/** Poste name for career alias `c` — stored id first, else first poste with the same points. */
export const CAREER_POSTE_NAME_SQL = `COALESCE(
  (SELECT ps.name_ar FROM ref_poste_superieur ps
   WHERE ps.id = c.poste_superieur_id AND ps.points = c.poste_superieur_index AND ps.is_deleted=0),
  (SELECT ps.name_ar FROM ref_poste_superieur ps
   WHERE ps.points = c.poste_superieur_index AND ps.is_deleted=0
   ORDER BY ps.scale_code DESC, ps.name_ar LIMIT 1))`;

/** Careers on poste `?id` with points `?pts`: id match, or legacy rows (no id) with those points. */
export const CAREER_ON_POSTE_SQL = `(c.poste_superieur_id = ? OR (c.poste_superieur_id IS NULL AND c.poste_superieur_index = ?))`;
