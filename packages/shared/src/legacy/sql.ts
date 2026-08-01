/** Escape SQL string literal. */
export function sqlStr(value: string | null | undefined): string {
  if (value == null) return 'NULL';
  return `'${String(value).replace(/'/g, "''")}'`.replace(/`/g, "'");
}

export function sqlNum(value: unknown): string {
  if (value == null || value === '') return 'NULL';
  const n = Number(String(value).replace(',', '.').trim());
  return Number.isFinite(n) ? String(n) : 'NULL';
}

export function newUuidFromLegacy(namespace: string, legacyPk: string): string {
  // Deterministic UUID-like id (not RFC formal) for stable re-imports
  const raw = `${namespace}:${legacyPk}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < raw.length; i++) {
    h1 ^= raw.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= raw.charCodeAt(raw.length - 1 - i);
    h2 = Math.imul(h2, 0x01000193);
  }
  const a = (h1 >>> 0).toString(16).padStart(8, '0');
  const b = (h2 >>> 0).toString(16).padStart(8, '0');
  const c = ((h1 ^ h2) >>> 0).toString(16).padStart(8, '0');
  const d = ((h1 + h2) >>> 0).toString(16).padStart(8, '0');
  return `${a.slice(0, 8)}-${b.slice(0, 4)}-4${b.slice(4, 7)}-8${c.slice(0, 3)}-${c.slice(3)}${d}`.slice(
    0,
    36,
  );
}

export function parseMoney(value: unknown): number {
  if (value == null || value === '') return 0;
  const n = Number(String(value).replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

export function parseIntSafe(value: unknown): number | null {
  if (value == null || value === '') return null;
  const n = parseInt(String(value).trim(), 10);
  return Number.isFinite(n) ? n : null;
}

/** Legacy Delphi often stores mois as Arabic/French month names. */
const MONTH_NAMES: Record<string, number> = {
  '1': 1,
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  '10': 10,
  '11': 11,
  '12': 12,
  janvier: 1,
  janv: 1,
  february: 2,
  fevrier: 2,
  février: 2,
  mars: 3,
  avril: 4,
  mai: 5,
  juin: 6,
  juillet: 7,
  aout: 8,
  août: 8,
  septembre: 9,
  octobre: 10,
  novembre: 11,
  decembre: 12,
  décembre: 12,
  جانفي: 1,
  يناير: 1,
  فيفري: 2,
  فبراير: 2,
  مارس: 3,
  أفريل: 4,
  ابريل: 4,
  ماي: 5,
  مايو: 5,
  جوان: 6,
  يونيو: 6,
  جويلية: 7,
  يوليو: 7,
  أوت: 8,
  اوث: 8,
  أغسطس: 8,
  سبتمبر: 9,
  أكتوبر: 10,
  اكتوبر: 10,
  نوفمبر: 11,
  ديسمبر: 12,
};

export function parseMonth(value: unknown): number | null {
  if (value == null || value === '') return null;
  const raw = String(value).trim();
  const asInt = parseIntSafe(raw);
  if (asInt != null && asInt >= 1 && asInt <= 12) return asInt;
  const key = raw.toLowerCase();
  if (MONTH_NAMES[key] != null) return MONTH_NAMES[key]!;
  if (MONTH_NAMES[raw] != null) return MONTH_NAMES[raw]!;
  // strip diacritics-ish / spaces
  const compact = key.replace(/\s+/g, '');
  return MONTH_NAMES[compact] ?? null;
}

export function mapFiliere(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = raw.toLowerCase();
  if (s.includes('tech') || raw.includes('تقن')) return 'technique';
  if (s.includes('admin') || raw.includes('إدار')) return 'administratif';
  if (s.includes('contrat') || raw.includes('متعاق')) return 'contractuel';
  return null;
}

/** Titulaire vs contractuel from filiere (not type_etat). */
export function employmentTypeFromFiliere(
  filiere: string | null | undefined,
): 'titulaire' | 'contractuel' {
  return mapFiliere(filiere) === 'contractuel' ? 'contractuel' : 'titulaire';
}

export function mapGender(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = String(raw).toLowerCase();
  if (s.startsWith('f') || raw.includes('أنث') || s === 'femme') return 'F';
  if (s.startsWith('m') || raw.includes('ذكر') || s === 'homme') return 'M';
  return null;
}
