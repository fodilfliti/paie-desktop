/**
 * Encode/decode sensitive DB fields.
 * Mode off (default): plaintext in `*_enc` columns.
 * Mode on: AES-GCM `v1.` via keyring (no `dev:` fallback when writing).
 */
import {
  decodeDevField,
  decryptField,
  encryptField,
  isDevCiphertext,
  isV1Ciphertext,
} from '@paie/shared';
import { resolveE2eeAesKey, resolveE2eeAesKeyCandidates } from '../secrets/keyring';
import { isLocalFieldCryptoEnabled } from './localFieldCryptoMode';

const DECRYPT_FAIL_PLACEHOLDER = '••••';

function encodeDevFallback(plain: string): string {
  return `dev:${btoa(plain)}`;
}

/** Extract plaintext from plain / `dev:` / `v1.` (needs key for v1). */
export async function toPlainFieldValue(enc: string | null | undefined): Promise<string | null> {
  if (enc == null || enc === '') return null;
  if (isV1Ciphertext(enc)) {
    const keys = await resolveE2eeAesKeyCandidates();
    if (keys.length === 0) return null;
    for (const key of keys) {
      try {
        return await decryptField(enc, key);
      } catch {
        /* try next */
      }
    }
    return null;
  }
  if (isDevCiphertext(enc)) {
    const plain = decodeDevField(enc);
    return plain === '' ? null : plain;
  }
  return enc;
}

/** Persist a numeric/string amount (payslip lines, nets, …). */
export async function encodeFieldValue(plain: string | number): Promise<string> {
  const text = String(plain);
  const enabled = await isLocalFieldCryptoEnabled();
  if (!enabled) return text;
  const key = await resolveE2eeAesKey();
  if (!key) {
    throw new Error(
      'Local field encryption is on but E2EE key is unavailable (keyring / VITE_OJOR_E2EE_MASTER_KEY_HEX)',
    );
  }
  return encryptField(text, key);
}

/**
 * Encode a text field, but keep the stored value when the plain text is unchanged:
 * re-encrypting yields a new ciphertext, which would look like an edit (pending pay change, sync churn).
 */
export async function encodeFieldValueIfChanged(
  plain: string | null | undefined,
  existingEnc: string | null | undefined,
): Promise<string | null> {
  const text = (plain ?? '').trim();
  if (!text) return null;
  if (existingEnc) {
    const old = await toPlainFieldValue(existingEnc);
    if ((old ?? '').trim() === text) return existingEnc;
  }
  return encodeFieldValue(text);
}

/**
 * Encode a known-plain value into the target local mode (used by migrator / pull normalize).
 */
export async function encodePlainForLocalMode(
  plain: string,
  enabled: boolean,
): Promise<string> {
  if (!enabled) return plain;
  const key = await resolveE2eeAesKey();
  if (!key) {
    throw new Error(
      'Local field encryption is on but E2EE key is unavailable (keyring / VITE_OJOR_E2EE_MASTER_KEY_HEX)',
    );
  }
  return encryptField(plain, key);
}

/**
 * Display / export: decrypt `v1.` (try keyring then env hex), decode `dev:`, else as-is.
 * Never returns raw `v1.` ciphertext on failure — uses placeholder instead.
 */
export async function decodeFieldValue(enc: string | null | undefined): Promise<string> {
  if (enc == null || enc === '') return '—';
  if (isV1Ciphertext(enc)) {
    const keys = await resolveE2eeAesKeyCandidates();
    if (keys.length === 0) {
      console.warn('[OjorDesk] E2EE decrypt: no key available');
      return DECRYPT_FAIL_PLACEHOLDER;
    }
    let lastErr: unknown;
    for (const key of keys) {
      try {
        return await decryptField(enc, key);
      } catch (e) {
        lastErr = e;
      }
    }
    console.warn('[OjorDesk] E2EE decrypt failed (wrong key or corrupt ciphertext)', lastErr);
    return DECRYPT_FAIL_PLACEHOLDER;
  }
  const decoded = decodeDevField(enc);
  return decoded === '' ? '—' : decoded;
}

/** Round-trip self-test for Admin: encrypt then decrypt with current key resolution. */
export async function testE2eeRoundTrip(
  sample = '12345.67',
): Promise<{ ok: boolean; message: string }> {
  const key = await resolveE2eeAesKey();
  if (!key) {
    return { ok: false, message: 'no-key' };
  }
  try {
    const cipher = await encryptField(sample, key);
    const plain = await decodeFieldValue(cipher);
    if (plain !== sample) {
      return { ok: false, message: `mismatch:${plain}` };
    }
    return { ok: true, message: 'ok' };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * Sync display helper for grids: plaintext, `dev:`, and non-crypto.
 * `v1.` values should be decoded via `decodeFieldValue` when loading rows.
 */
export function decodeDev(enc: string | null): string {
  if (!enc) return '—';
  if (isV1Ciphertext(enc)) return DECRYPT_FAIL_PLACEHOLDER;
  const decoded = decodeDevField(enc);
  if (decoded === '') return '—';
  return decoded === enc && enc.startsWith('dev:') ? enc : decoded || '—';
}

export function encodeDev(n: number): string {
  return encodeDevFallback(String(n));
}
