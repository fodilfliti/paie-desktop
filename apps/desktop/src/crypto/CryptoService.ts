/**
 * Client-side AES-256-GCM field encryption (Web Crypto API).
 * Ciphertext format (base64url): `v1.<iv>.<ciphertext+tag>`
 *
 * The master key must come from OS keyring / Tauri — never hardcode keys.
 */

const VERSION = 'v1';
const IV_BYTES = 12;
const ALGO = 'AES-GCM';

export type AesRawKey = CryptoKey;

function toBase64Url(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = '';
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]!);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(s: string): Uint8Array {
  const pad = s.length % 4 === 0 ? '' : '='.repeat(4 - (s.length % 4));
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + pad;
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function utf8(s: string): Uint8Array {
  return new TextEncoder().encode(s);
}

function utf8decode(bytes: ArrayBuffer): string {
  return new TextDecoder().decode(bytes);
}

/** Import a 32-byte key (hex or raw base64url) as AES-256 CryptoKey. */
export async function importAesKeyFromBase64Url(keyB64: string): Promise<AesRawKey> {
  const raw = fromBase64Url(keyB64);
  if (raw.byteLength !== 32) {
    throw new Error(`AES-256 key must be 32 bytes (got ${raw.byteLength})`);
  }
  return crypto.subtle.importKey('raw', raw, { name: ALGO }, false, [
    'encrypt',
    'decrypt',
  ]);
}

/** Generate a new random AES-256 key (store in OS keyring via Tauri). */
export async function generateAesKey(): Promise<{ key: AesRawKey; exportB64: string }> {
  const key = await crypto.subtle.generateKey({ name: ALGO, length: 256 }, true, [
    'encrypt',
    'decrypt',
  ]);
  const raw = await crypto.subtle.exportKey('raw', key);
  return { key, exportB64: toBase64Url(raw) };
}

/**
 * Encrypt plaintext with AES-256-GCM.
 * @param plainText UTF-8 string
 * @param key CryptoKey or base64url-encoded 32-byte key material
 */
export async function encryptField(
  plainText: string,
  key: AesRawKey | string,
): Promise<string> {
  const cryptoKey = typeof key === 'string' ? await importAesKeyFromBase64Url(key) : key;
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const cipherBuf = await crypto.subtle.encrypt(
    { name: ALGO, iv },
    cryptoKey,
    utf8(plainText),
  );
  return `${VERSION}.${toBase64Url(iv)}.${toBase64Url(cipherBuf)}`;
}

/**
 * Decrypt ciphertext produced by `encryptField`.
 */
export async function decryptField(
  cipherText: string,
  key: AesRawKey | string,
): Promise<string> {
  const cryptoKey = typeof key === 'string' ? await importAesKeyFromBase64Url(key) : key;
  const parts = cipherText.split('.');
  if (parts.length !== 3 || parts[0] !== VERSION) {
    throw new Error('Unsupported ciphertext format');
  }
  const iv = fromBase64Url(parts[1]!);
  const data = fromBase64Url(parts[2]!);
  const plainBuf = await crypto.subtle.decrypt(
    { name: ALGO, iv },
    cryptoKey,
    data,
  );
  return utf8decode(plainBuf);
}

/** Fields that MUST be encrypted before outbox / network (Master Spec). */
export const SENSITIVE_FIELD_KEYS = [
  'base_salary',
  'bonuses',
  'deductions',
  'net_salary',
  'bank_account_number',
] as const;

export type SensitiveFieldKey = (typeof SENSITIVE_FIELD_KEYS)[number];

export async function encryptSensitiveRecord<T extends Record<string, unknown>>(
  record: T,
  key: AesRawKey | string,
  keys: readonly string[] = SENSITIVE_FIELD_KEYS,
): Promise<T> {
  const out: Record<string, unknown> = { ...record };
  for (const k of keys) {
    if (k in out && out[k] != null && out[k] !== '') {
      out[k] = await encryptField(String(out[k]), key);
    }
  }
  return out as T;
}

export const CryptoService = {
  generateAesKey,
  importAesKeyFromBase64Url,
  encryptField,
  decryptField,
  encryptSensitiveRecord,
  SENSITIVE_FIELD_KEYS,
};

export default CryptoService;
