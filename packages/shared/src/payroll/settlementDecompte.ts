/**
 * Settlement "Décomptes" (Paie_old decomptes.db) — NOT تفصيل الحساب (`decompte.ts`).
 * Amounts are stored; ASCII uses `net` + employee bank join at export time.
 */
import { moisAnnee } from './bankAsciiExport';

export interface SettlementDecompteAmounts {
  base: number;
  irg: number;
  montant: number;
  ifr: number;
  ss: number;
  net: number;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

/** Round all amount fields to cents. */
export function normalizeSettlementAmounts(
  a: Partial<SettlementDecompteAmounts>,
): SettlementDecompteAmounts {
  return {
    base: round2(a.base ?? 0),
    irg: round2(a.irg ?? 0),
    montant: round2(a.montant ?? 0),
    ifr: round2(a.ifr ?? 0),
    ss: round2(a.ss ?? 0),
    net: round2(a.net ?? 0),
  };
}

/**
 * Optional UI helper only — legacy stores `net` manually.
 * Suggests montant − irg − ss − ifr (never negative).
 */
export function suggestSettlementNet(
  a: Pick<SettlementDecompteAmounts, 'montant' | 'irg' | 'ss' | 'ifr'>,
): number {
  return Math.max(0, round2(a.montant - a.irg - a.ss - a.ifr));
}

/** Legacy MOIS_ANNEE string (MMYYYY). */
export function settlementMoisAnnee(year: number, month: number): string {
  return moisAnnee(year, month);
}

export function parseSettlementMoisAnnee(raw: string): { year: number; month: number } | null {
  // Paradox stores MMYYYY (072026). Some decomptes rows omit the leading zero (72026 / 92026).
  let digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length === 5) digits = `0${digits}`;
  if (digits.length !== 6) return null;
  const month = Number(digits.slice(0, 2));
  const year = Number(digits.slice(2));
  if (!Number.isFinite(month) || !Number.isFinite(year) || month < 1 || month > 12) {
    return null;
  }
  return { year, month };
}
