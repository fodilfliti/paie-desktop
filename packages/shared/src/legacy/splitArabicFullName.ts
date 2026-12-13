/**
 * FR-guided split of Algerian Arabic full names (NOM_PRENOM_ARABE).
 * Order assumed: family name tokens, then given name tokens.
 */

export type NameSplitConfidence = 'high' | 'medium' | 'low';

export interface SplitArabicFullNameInput {
  fullAr: string | null | undefined;
  lastNameFr?: string | null;
  firstNameFr?: string | null;
  /** Optional already-split Arabic from SQL Server */
  hintLastAr?: string | null;
  hintFirstAr?: string | null;
}

export interface SplitArabicFullNameResult {
  lastNameAr: string | null;
  firstNameAr: string | null;
  confidence: NameSplitConfidence;
}

/** Prefixes that bind to the following token(s) as one family/given unit. */
const FAMILY_PREFIXES = new Set([
  'بن',
  'ابن',
  'بنت',
  'بو',
  'بل',
  'آل',
  'ولد',
  'ابنة',
]);

/** `عبد` + these form a compound given name (عبد الحفيظ, عبد الله, …). */
const ABD_FOLLOWERS = new Set([
  'الله',
  'اللّه',
  'الرحمن',
  'الرحيم',
  'القادر',
  'القدوس',
  'العزيز',
  'الحفيظ',
  'الحفيظ',
  'الناصر',
  'الوهاب',
  'الوهـــاب',
  'الغني',
  'الغاني',
  'السلام',
  'الصمد',
  'الكريم',
  'الجليل',
  'المجيد',
  'الستار',
  'التواب',
  'الرؤوف',
  'الرؤوف',
  'الفتاح',
  'إلاه',
  'الاه',
  'الإله',
]);

/** Second half of * الدين compounds. */
const DIN_FOLLOWERS = new Set(['الدين', 'دين']);

function normalizeAr(raw: string): string {
  return raw
    .replace(/\u0640/g, '') // tatweel
    .replace(/[.\u060C,;:!?؟]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokensOf(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const n = normalizeAr(String(raw));
  return n ? n.split(' ').filter(Boolean) : [];
}

function joinTokens(parts: string[]): string | null {
  const s = parts.join(' ').trim();
  return s || null;
}

function tokenMultiset(parts: string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const p of parts) {
    m.set(p, (m.get(p) ?? 0) + 1);
  }
  return m;
}

function multisetSubset(inner: Map<string, number>, outer: Map<string, number>): boolean {
  for (const [k, v] of inner) {
    if ((outer.get(k) ?? 0) < v) return false;
  }
  return true;
}

/**
 * Merge compound runs left-to-right into "units" (each unit may be multi-word).
 */
export function mergeArabicNameUnits(tokens: string[]): string[] {
  const units: string[] = [];
  let i = 0;
  while (i < tokens.length) {
    const t = tokens[i]!;
    // Glued عبد* already one token
    if (t.startsWith('عبد') && t.length > 3) {
      units.push(t);
      i++;
      continue;
    }
    if (t === 'عبد' && i + 1 < tokens.length) {
      const nxt = tokens[i + 1]!;
      if (ABD_FOLLOWERS.has(nxt) || nxt.startsWith('ال')) {
        units.push(`${t} ${nxt}`);
        i += 2;
        continue;
      }
    }
    if (FAMILY_PREFIXES.has(t) && i + 1 < tokens.length) {
      units.push(`${t} ${tokens[i + 1]!}`);
      i += 2;
      continue;
    }
    // كمال الدين / نور الدين — keep previous unit if mid-name; as standalone merge with next
    if (DIN_FOLLOWERS.has(t) && units.length > 0) {
      const prev = units.pop()!;
      units.push(`${prev} ${t}`);
      i++;
      continue;
    }
    units.push(t);
    i++;
  }
  return units;
}

function foldFr(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toUpperCase()
    .replace(/[^A-Z\s'-]/g, ' ')
    .replace(/[\s'-]+/g, ' ')
    .trim();
}

/** How many Arabic units the French family name likely occupies. */
export function estimateFrLastUnitCount(lastNameFr: string | null | undefined): number {
  if (!lastNameFr?.trim()) return 1;
  const parts = foldFr(lastNameFr).split(' ').filter(Boolean);
  if (parts.length > 1) return parts.length;
  const one = parts[0] ?? '';
  if (/^(BEN|BEL|BIN|BOU)(?![AEIOUY]*$)/.test(one) && one.length >= 5) {
    // BENKAHLA, BENAISSA, BELHADJ, BOUKLI — typically 2 AR units
    // BOUMEDIENE / BOUBEKEUR as single given-style names stay 1 when they are prenoms;
    // as family names BOU* usually 2 unless very short
    if (/^BOU(MED|BEK|CIF|DRE|DJEN)/.test(one)) return 1;
    return 2;
  }
  if (/^(EL|AL)[A-Z]{3,}/.test(one)) return 2;
  return 1;
}

/** How many Arabic units the French given name likely occupies. */
export function estimateFrFirstUnitCount(firstNameFr: string | null | undefined): number {
  if (!firstNameFr?.trim()) return 1;
  const parts = foldFr(firstNameFr).split(' ').filter(Boolean);
  if (parts.length > 1) {
    let n = 0;
    for (const p of parts) n += estimateFrFirstUnitCount(p);
    return Math.max(1, n);
  }
  const one = parts[0] ?? '';
  if (/^ABD/.test(one) || /^ABDEL/.test(one)) return 2;
  if (/EDDINE$|EDINE$|ALDIN$|ELDIN$/.test(one)) return 2;
  if (/^MOHAMED-|^MOHAMMED-/.test(one)) return 2;
  if (one.includes('-')) return Math.max(2, one.split('-').filter(Boolean).length);
  return 1;
}

function tryHintSplit(
  units: string[],
  hintLastAr?: string | null,
  hintFirstAr?: string | null,
): SplitArabicFullNameResult | null {
  const lastHint = tokensOf(hintLastAr);
  const firstHint = tokensOf(hintFirstAr);
  if (!lastHint.length && !firstHint.length) return null;
  const fullMs = tokenMultiset(units.flatMap((u) => u.split(' ')));
  const hintMs = tokenMultiset([...lastHint, ...firstHint]);
  if (!multisetSubset(hintMs, fullMs)) return null;
  if (lastHint.length || firstHint.length) {
    return {
      lastNameAr: joinTokens(lastHint),
      firstNameAr: joinTokens(firstHint),
      confidence: 'high',
    };
  }
  return null;
}

/**
 * Split Arabic full name into last / first using FR structure + compound rules.
 */
export function splitArabicFullName(input: SplitArabicFullNameInput): SplitArabicFullNameResult {
  const rawTokens = tokensOf(input.fullAr);
  if (!rawTokens.length) {
    return { lastNameAr: null, firstNameAr: null, confidence: 'low' };
  }

  const units = mergeArabicNameUnits(rawTokens);
  const hinted = tryHintSplit(units, input.hintLastAr, input.hintFirstAr);
  if (hinted) return hinted;

  const hasFr = !!(input.lastNameFr?.trim() || input.firstNameFr?.trim());
  let lastCount = estimateFrLastUnitCount(input.lastNameFr);
  let firstCount = estimateFrFirstUnitCount(input.firstNameFr);

  // Drop "زوجة …" trailing spouse annotations from given side when present
  const wifeIdx = units.findIndex((u) => u === 'زوجة' || u.startsWith('زوجة'));
  const workUnits = wifeIdx > 0 ? units.slice(0, wifeIdx) : units;

  if (workUnits.length === 1) {
    return { lastNameAr: workUnits[0]!, firstNameAr: null, confidence: hasFr ? 'medium' : 'low' };
  }

  if (!hasFr) {
    const mid = Math.max(1, Math.floor(workUnits.length / 2));
    return {
      lastNameAr: joinTokens(workUnits.slice(0, mid)),
      firstNameAr: joinTokens(workUnits.slice(mid)),
      confidence: 'low',
    };
  }

  // Fit FR expected counts into available units
  if (lastCount + firstCount > workUnits.length) {
    // Prefer keeping FR last estimate, shrink first
    firstCount = Math.max(1, workUnits.length - lastCount);
    if (lastCount >= workUnits.length) {
      lastCount = Math.max(1, workUnits.length - 1);
      firstCount = workUnits.length - lastCount;
    }
  } else if (lastCount + firstCount < workUnits.length) {
    // Extra AR tokens → extend given name (e.g. double prenoms, عبد الناصر)
    firstCount = workUnits.length - lastCount;
  }

  if (workUnits.length === 2) {
    lastCount = 1;
    firstCount = 1;
  }

  const lastParts = workUnits.slice(0, lastCount);
  const firstParts = workUnits.slice(lastCount);
  return {
    lastNameAr: joinTokens(lastParts),
    firstNameAr: joinTokens(firstParts),
    confidence: lastCount + firstCount === workUnits.length ? 'medium' : 'medium',
  };
}
