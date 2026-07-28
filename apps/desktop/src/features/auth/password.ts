import { scrypt } from '@noble/hashes/scrypt.js';

const SCRYPT_OPTS = { N: 16384, r: 8, p: 1, dkLen: 32 } as const;

function b64ToBytes(b64: string): Uint8Array {
  const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
  const bin = atob(b64 + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToB64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!);
  return btoa(bin);
}

/** Format matches seed-anonymized.ts: scrypt$saltB64$hashB64 */
export function hashPassword(password: string): string {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = scrypt(new TextEncoder().encode(password), salt, SCRYPT_OPTS);
  return `scrypt$${bytesToB64(salt)}$${bytesToB64(hash)}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const salt = b64ToBytes(parts[1]!);
  const expected = b64ToBytes(parts[2]!);
  const actual = scrypt(new TextEncoder().encode(password), salt, SCRYPT_OPTS);
  if (actual.length !== expected.length) return false;
  let ok = 0;
  for (let i = 0; i < actual.length; i++) ok |= actual[i]! ^ expected[i]!;
  return ok === 0;
}
