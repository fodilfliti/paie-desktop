/**
 * Encode/decode sensitive DB fields: prefer AES-GCM `v1.` via keyring; fall back to `dev:`.
 */
import { decodeDevField, decryptField, encryptField, isV1Ciphertext } from '@paie/shared';
import { resolveE2eeAesKey, resolveE2eeAesKeyCandidates } from '../secrets/keyring';

const DECRYPT_FAIL_PLACEHOLDER = '••••';

function encodeDevFallback(plain: string): string {
  return `dev:${btoa(plain)}`;
}

/** Persist a numeric/string amount (payslip lines, nets, …). */
export async function encodeFieldValue(plain: string | number): Promise<string> {
  const text = String(plain);
  const key = await resolveE2eeAesKey();
  if (key) return encryptField(text, key);
  return encodeDevFallback(text);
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
 * Sync display helper for grids: `dev:` and plaintext only.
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
