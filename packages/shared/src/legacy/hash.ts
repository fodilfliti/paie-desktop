/** Stable content hash for incremental import (Node + browser). */

function fnv1a(str: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** Canonical JSON-ish hash of selected fields (order-stable). */
export function contentHash(parts: Record<string, unknown>): string {
  const keys = Object.keys(parts).sort();
  const payload = keys
    .map((k) => `${k}=${parts[k] == null ? '' : String(parts[k]).trim()}`)
    .join('|');
  // double pass for longer fingerprint
  return fnv1a(payload) + fnv1a(payload.split('').reverse().join(''));
}

export function legacyPk(value: unknown): string {
  if (value == null) return '';
  const s = String(value).trim();
  if (s === '') return '';
  // SQL Server numeric columns often stringify as "12.0000"
  if (/^-?\d+(\.0+)?$/.test(s)) return String(parseInt(s, 10));
  const n = Number(s);
  if (Number.isFinite(n) && String(n) !== s && /^\d+\.\d+$/.test(s)) {
    return String(Math.trunc(n));
  }
  return s;
}
