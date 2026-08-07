/**
 * CLI encodeField: plaintext when local field crypto is off (default);
 * AES-GCM `v1.` when on and key is available.
 */
import {
  encryptField,
  importAesKeyFromHex,
  parseLocalFieldCrypto,
} from '../../packages/shared/src/index.ts';

function envFlag(name: string): string {
  return (process.env[name] || '').trim();
}

function isLocalFieldCryptoOn(): boolean {
  return parseLocalFieldCrypto(
    envFlag('OJOR_LOCAL_FIELD_CRYPTO') || envFlag('VITE_OJOR_LOCAL_FIELD_CRYPTO'),
    false,
  );
}

export async function createCliEncodeField(): Promise<(plain: string) => string | Promise<string>> {
  if (!isLocalFieldCryptoOn()) {
    return (plain: string) => String(plain);
  }

  const hex =
    envFlag('OJOR_E2EE_MASTER_KEY_HEX') || envFlag('VITE_OJOR_E2EE_MASTER_KEY_HEX');
  if (!hex) {
    throw new Error(
      '[legacy-import] Local field crypto is on but OJOR_E2EE_MASTER_KEY_HEX / VITE_OJOR_E2EE_MASTER_KEY_HEX is missing',
    );
  }
  const key = await importAesKeyFromHex(hex);
  return (plain: string) => encryptField(plain, key);
}
