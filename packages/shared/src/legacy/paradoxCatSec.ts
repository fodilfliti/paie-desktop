/**
 * Paradox / Paie_old `CAT_SEC_ORIGINE` — same fixed positions as Delphi
 * `maj_personnel_pas.pas`:
 *   copy(Value, 1, 4) → origin cat-sec (e.g. "15-1")
 *   copy(Value, 7, 2) → **new_categorie** used for pay / reports
 *
 * `personnel.CATEGORIE` is often stale; reports use new_cat (e.g. "15-1  16" → 16).
 */
export function parseParadoxCatSecOrigine(raw: string | null | undefined): {
  originCatSec: string | null;
  /** Pay category (Delphi `xnew_categorie`) */
  newCategory: number | null;
} {
  const s = raw == null ? '' : String(raw);
  if (!s.trim()) return { originCatSec: null, newCategory: null };
  // Delphi Copy is 1-based; slice(0,4) / slice(6,8) match copy(1,4) / copy(7,2)
  const originCatSec = s.slice(0, 4).trim() || null;
  const newRaw = s.slice(6, 8).trim();
  if (!newRaw) return { originCatSec, newCategory: null };
  const n = Number.parseInt(newRaw, 10);
  return {
    originCatSec,
    newCategory: Number.isFinite(n) && n > 0 ? n : null,
  };
}

/** Prefer CAT_SEC_ORIGINE new_cat; fall back to personnel.CATEGORIE. */
export function resolveParadoxCategoryNo(
  catSecOrigine: string | null | undefined,
  categorie: string | number | null | undefined,
): number | null {
  const fromCso = parseParadoxCatSecOrigine(catSecOrigine).newCategory;
  if (fromCso != null) return fromCso;
  if (categorie == null || categorie === '') return null;
  const n = Number.parseInt(String(categorie).trim(), 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}
