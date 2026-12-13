/**
 * Shared order for payment reports that list workers:
 * الرقم الاستدلالي → الدرجة → نقاط المنصب → الاسم.
 * Numeric keys: **big → small** (descending). Name: alphabetic (ar).
 */

export type PaymentWorkerSortKey = {
  indexNo?: number | string | null;
  degree?: number | string | null;
  /** نقاط المنصب الأعلى (poste supérieur index), or primePoste amount. */
  postePoints?: number | string | null;
  /** Fallback when postePoints omitted (R1 slips carry calc.primePoste). */
  primePoste?: number | null;
  calc?: { primePoste?: number | null } | null;
  fullName?: string | null;
};

/** Missing numeric → sorts last even when comparing descending (b − a). */
function toSortNum(v: number | string | null | undefined): number {
  if (v == null || v === '') return Number.NEGATIVE_INFINITY;
  if (typeof v === 'number') {
    return Number.isFinite(v) ? v : Number.NEGATIVE_INFINITY;
  }
  const n = Number(String(v).trim().replace(',', '.'));
  return Number.isFinite(n) ? n : Number.NEGATIVE_INFINITY;
}

function posteKey(w: PaymentWorkerSortKey): number {
  return toSortNum(
    w.postePoints ?? w.primePoste ?? w.calc?.primePoste ?? null,
  );
}

function nameKey(v: string | null | undefined): string {
  return (v ?? '').trim();
}

/** Compare: index ↓ → degree ↓ → poste ↓ → fullName (ar ↑). */
export function comparePaymentWorkers(
  a: PaymentWorkerSortKey,
  b: PaymentWorkerSortKey,
): number {
  const byIndex = toSortNum(b.indexNo) - toSortNum(a.indexNo);
  if (byIndex !== 0) return byIndex;
  const byDegree = toSortNum(b.degree) - toSortNum(a.degree);
  if (byDegree !== 0) return byDegree;
  const byPoste = posteKey(b) - posteKey(a);
  if (byPoste !== 0) return byPoste;
  return nameKey(a.fullName).localeCompare(nameKey(b.fullName), 'ar');
}

/** Stable copy sorted for payment worker lists (big → small on numeric keys). */
export function sortPaymentWorkers<T extends PaymentWorkerSortKey>(
  slips: readonly T[],
): T[] {
  return [...slips].sort(comparePaymentWorkers);
}
