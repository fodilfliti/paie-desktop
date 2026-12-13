/**
 * Paie_old / Paradox `tb_banque.CD_BANQUE` → seeded `ref_bank.code`.
 *
 * Seeds (002/003) carry Paie_new legacy codes (CCP=10, TRESOR=11) which collide
 * with Paradox (ORD=10, CCP=11, TRESOR=15). Import must prefer this map + abr
 * labels over seed `legacy_code`.
 */
import { normalizeBankAbrArKey, normalizeBankLookupKey } from './bankResolve';

/** Site coding from bddold/tb_banque (wilaya Paie_old). */
export const PARADOX_CD_BANQUE_TO_SEED_CODE: Readonly<Record<string, string>> = {
  '10': 'ORD',
  '11': 'CCP',
  '12': 'BNA',
  '13': 'BEA',
  '14': 'CPA',
  '15': 'TRESOR',
  '17': 'BADR',
  '18': 'BDL',
  '19': 'TRUST',
  '20': 'CNEP',
  '21': 'SG',
  '22': 'AGB',
};

export interface ParadoxBankSeedLike {
  id: string;
  code: string | null;
  abr_fr: string | null;
  abr_ar: string | null;
  payment_method_id: string | null;
}

/** Compact abr key: drop spaces/punctuation so `ب.خ.ج` ≈ `ب خ ج`. */
export function compactBankAbrKey(raw: string | null | undefined): string {
  return normalizeBankAbrArKey(raw).replace(/[\s.·•\u06D4_-]+/g, '');
}

function matchSeedByLabel(
  label: string | null | undefined,
  seeds: ParadoxBankSeedLike[],
): ParadoxBankSeedLike | null {
  if (label == null || !String(label).trim()) return null;
  const latin = normalizeBankLookupKey(label);
  const ar = normalizeBankAbrArKey(label);
  const compact = compactBankAbrKey(label);
  for (const b of seeds) {
    if (b.code && normalizeBankLookupKey(b.code) === latin) return b;
    if (b.abr_fr && normalizeBankLookupKey(b.abr_fr) === latin) return b;
    if (b.abr_ar && normalizeBankAbrArKey(b.abr_ar) === ar) return b;
    if (b.abr_ar && compactBankAbrKey(b.abr_ar) === compact) return b;
    if (b.abr_fr && compactBankAbrKey(b.abr_fr) === compact) return b;
  }
  // Latin tokens inside mixed labels (e.g. "بنك خليج جAGB")
  const upper = String(label).toUpperCase();
  for (const b of seeds) {
    const code = (b.code ?? '').toUpperCase();
    if (code && code.length >= 2 && upper.includes(code)) return b;
  }
  return null;
}

/**
 * Resolve Paradox CD_BANQUE (+ optional BANQUE label) to a seeded bank row.
 * Prefer explicit CD map; fall back to abr/code label match.
 */
export function resolveParadoxBankSeed(
  cdBanque: string | null | undefined,
  banqueLabel: string | null | undefined,
  seeds: ParadoxBankSeedLike[],
): ParadoxBankSeedLike | null {
  const code = cdBanque != null ? String(cdBanque).trim() : '';
  if (code) {
    const seedCode = PARADOX_CD_BANQUE_TO_SEED_CODE[code];
    if (seedCode) {
      const hit = seeds.find((b) => (b.code ?? '').toUpperCase() === seedCode);
      if (hit) return hit;
    }
  }
  return matchSeedByLabel(banqueLabel, seeds);
}
