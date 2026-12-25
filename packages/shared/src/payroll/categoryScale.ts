/**
 * Category / echelon grille helpers (ref_category_scale ↔ Delphi t_categorie).
 * SB = base_index × 45; IEP = echelon_index (e1…e12) × 45.
 */

export interface CategoryScaleRow {
  category_no: number;
  base_index: number;
  e1: number | null;
  e2: number | null;
  e3: number | null;
  e4: number | null;
  e5: number | null;
  e6: number | null;
  e7: number | null;
  e8: number | null;
  e9: number | null;
  e10: number | null;
  e11: number | null;
  e12: number | null;
}

/** Paradox échelon 99 = contractuel: no grille; echelon_index holds NBRE_IEP (‰ of base). */
export const CONTRACT_ECHELON = 99;
/** NBRE_IEP gained per year of service (1.40 %). */
export const CONTRACT_IEP_PER_YEAR = 14;

export function isContractEchelon(echelon: number | null | undefined): boolean {
  return Number(echelon) === CONTRACT_ECHELON;
}

/** Titulaire 1–12, or contractuel 99. Échelon 0 is not a valid saved post. */
export function isSavableCareerEchelon(echelon: number | null | undefined): boolean {
  const n = Number(echelon);
  return (Number.isFinite(n) && n >= 1 && n <= 12) || n === CONTRACT_ECHELON;
}

export function contractYearsFromIep(echelonIndex: number | null | undefined): number {
  return Math.round((Number(echelonIndex) || 0) / CONTRACT_IEP_PER_YEAR);
}

export function contractPctFromIep(echelonIndex: number | null | undefined): number {
  return (Number(echelonIndex) || 0) / 10;
}

/** Last-resort defaults when career + scale are both missing (legacy hardcoded). */
export const FALLBACK_BASE_INDEX = 498;
export const FALLBACK_ECHELON_INDEX = 25;

const ECHELON_KEYS = [
  'e1',
  'e2',
  'e3',
  'e4',
  'e5',
  'e6',
  'e7',
  'e8',
  'e9',
  'e10',
  'e11',
  'e12',
] as const;

/** Delphi echelonChange: select e_N from t_categorie — here columns are e1…e12. */
export function echelonPointsFromScale(
  scale: CategoryScaleRow | null | undefined,
  echelon: number | null | undefined,
): number | null {
  if (!scale || echelon == null) return null;
  const n = Number(echelon);
  if (!Number.isFinite(n) || n < 0 || n > 12) return null;
  if (n === 0) return 0;
  const key = ECHELON_KEYS[n - 1]!;
  const v = scale[key];
  if (v == null) return null;
  const num = Number(v);
  return Number.isFinite(num) ? num : null;
}

export interface CareerIndexFields {
  base_index?: number | null;
  echelon_index?: number | null;
  category_no?: number | null;
  echelon?: number | null;
}

export interface ResolvedPayIndices {
  pointCategorie: number;
  pointEchelon: number;
  /** true when at least one index came from the scale rather than stored career */
  fromScale: boolean;
  /** true when still using hardcoded 498/25 */
  usedHardcodedFallback: boolean;
}

/**
 * Prefer stored career indices; if null, fill from ref_category_scale for category+échelon;
 * only then fall back to 498/25.
 */
export function resolvePayIndices(
  career: CareerIndexFields,
  scale?: CategoryScaleRow | null,
): ResolvedPayIndices {
  let fromScale = false;
  let usedHardcodedFallback = false;

  let pointCategorie: number;
  if (career.base_index != null && Number.isFinite(Number(career.base_index))) {
    pointCategorie = Number(career.base_index);
  } else if (scale?.base_index != null && Number.isFinite(Number(scale.base_index))) {
    pointCategorie = Number(scale.base_index);
    fromScale = true;
  } else {
    pointCategorie = FALLBACK_BASE_INDEX;
    usedHardcodedFallback = true;
  }

  let pointEchelon: number;
  if (career.echelon_index != null && Number.isFinite(Number(career.echelon_index))) {
    pointEchelon = Number(career.echelon_index);
  } else {
    const fromE = echelonPointsFromScale(scale, career.echelon);
    if (fromE != null) {
      pointEchelon = fromE;
      fromScale = true;
    } else {
      pointEchelon = FALLBACK_ECHELON_INDEX;
      usedHardcodedFallback = true;
    }
  }

  return { pointCategorie, pointEchelon, fromScale, usedHardcodedFallback };
}

/** Fill NULL career indices from scale (heal / UI auto-fill). Idempotent when already set. */
export function fillCareerIndicesFromScale(
  career: CareerIndexFields,
  scale: CategoryScaleRow | null | undefined,
): { base_index: number | null; echelon_index: number | null; changed: boolean } {
  let base = career.base_index ?? null;
  let ech = career.echelon_index ?? null;
  let changed = false;
  if (base == null && scale?.base_index != null) {
    base = Number(scale.base_index);
    changed = true;
  }
  if (ech == null) {
    const fromE = echelonPointsFromScale(scale, career.echelon);
    if (fromE != null) {
      ech = fromE;
      changed = true;
    }
  }
  return { base_index: base, echelon_index: ech, changed };
}

/**
 * Align career indices to the official grille for current category + échelon.
 * Paradox slips often keep a stale NBRE_IEP (previous échelon); live calc must use eN.
 */
export function syncCareerIndicesFromScale(
  career: CareerIndexFields,
  scale: CategoryScaleRow | null | undefined,
): { base_index: number | null; echelon_index: number | null; changed: boolean } {
  let base = career.base_index ?? null;
  let ech = career.echelon_index ?? null;
  let changed = false;
  if (scale?.base_index != null && Number.isFinite(Number(scale.base_index))) {
    const nextBase = Number(scale.base_index);
    if (base !== nextBase) {
      base = nextBase;
      changed = true;
    }
  }
  const fromE = echelonPointsFromScale(scale, career.echelon);
  if (fromE != null && ech !== fromE) {
    ech = fromE;
    changed = true;
  }
  return { base_index: base, echelon_index: ech, changed };
}
