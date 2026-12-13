/**
 * Map legacy type_compte / bank labels → ref_bank (+ payment_method_id).
 * Delphi stores Arabic abr_ar (e.g. "ح ب ج"); Latin codes (CCP) also accepted.
 */
export interface BankResolveRow {
  id: string;
  code: string | null;
  abr_fr: string | null;
  abr_ar: string | null;
  legacy_code: string | null;
  payment_method_id: string | null;
}

export function normalizeBankLookupKey(raw: string | null | undefined): string {
  if (raw == null) return '';
  return String(raw)
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();
}

/** Normalize Arabic abr keys: collapse spaces/dots, keep Arabic as-is after trim. */
export function normalizeBankAbrArKey(raw: string | null | undefined): string {
  if (raw == null) return '';
  return String(raw)
    .trim()
    .replace(/[.\u06D4·•]+/g, ' ')
    .replace(/\s+/g, ' ');
}

export function buildBankResolvers(banks: BankResolveRow[]): {
  resolveBankId: (typeCompte: string | null | undefined) => string | null;
  resolvePaymentMethodId: (typeCompte: string | null | undefined) => string | null;
} {
  const byKey = new Map<string, { bankId: string; pmId: string | null }>();

  const put = (key: string, bankId: string, pmId: string | null) => {
    if (!key) return;
    byKey.set(key, { bankId, pmId });
  };

  for (const b of banks) {
    const entry = { bankId: b.id, pmId: b.payment_method_id };
    put(normalizeBankLookupKey(b.code), entry.bankId, entry.pmId);
    put(normalizeBankLookupKey(b.abr_fr), entry.bankId, entry.pmId);
    put(normalizeBankAbrArKey(b.abr_ar), entry.bankId, entry.pmId);
    put(normalizeBankLookupKey(b.legacy_code), entry.bankId, entry.pmId);
  }

  const lookup = (typeCompte: string | null | undefined) => {
    if (typeCompte == null || !String(typeCompte).trim()) return null;
    const latin = normalizeBankLookupKey(typeCompte);
    const ar = normalizeBankAbrArKey(typeCompte);
    return byKey.get(latin) ?? byKey.get(ar) ?? null;
  };

  return {
    resolveBankId: (t) => lookup(t)?.bankId ?? null,
    resolvePaymentMethodId: (t) => lookup(t)?.pmId ?? null,
  };
}
