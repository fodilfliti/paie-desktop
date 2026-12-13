/**
 * Soft-archive employees by matricule (status_code='0').
 * Excel lists often omit the leading zero (31370 → 031370).
 */
import { sqlStr } from './sql';
import type { SqlOp } from './types';

/** Normalize Paradox / Excel matricule to padded digits (default width 6). */
export function normalizeArchiveMatricule(raw: string | null | undefined, width = 6): string | null {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (!digits) return null;
  if (digits.length >= width) return digits;
  return digits.padStart(width, '0');
}

export function uniqueNormalizedMatricules(rawList: Iterable<string>, width = 6): string[] {
  const out = new Set<string>();
  for (const raw of rawList) {
    const m = normalizeArchiveMatricule(raw, width);
    if (m) out.add(m);
  }
  return [...out].sort();
}

/** Build UPDATE ops: status_code=0 for matching active employees. */
export function buildArchiveEmployeesByMatriculeOps(
  matricules: string[],
  nowIso: string,
): SqlOp[] {
  const mats = uniqueNormalizedMatricules(matricules);
  if (!mats.length) return [];
  const inList = mats.map((m) => sqlStr(m)).join(', ');
  return [
    {
      kind: 'exec',
      sql: `UPDATE employees SET status_code='0', updated_at=${sqlStr(nowIso)}, is_synced=0
        WHERE is_deleted=0 AND status_code<>'0'
          AND (
            matricule IN (${inList})
            OR REPLACE(REPLACE(matricule,' ',''),'-','') IN (${inList})
          )`,
    },
  ];
}
