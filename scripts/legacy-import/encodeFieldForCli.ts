/**
 * CLI encodeField: AES-GCM `v1.` when OJOR_E2EE_MASTER_KEY_HEX (or VITE_…) is set;
 * otherwise `dev:` with a one-line warning.
 */
import {
  encodeDevField,
  encryptField,
  importAesKeyFromHex,
} from '../../packages/shared/src/index.ts';

export async function createCliEncodeField(): Promise<(plain: string) => string | Promise<string>> {
  const hex = (
    process.env.OJOR_E2EE_MASTER_KEY_HEX ||
    process.env.VITE_OJOR_E2EE_MASTER_KEY_HEX ||
    ''
  ).trim();
  if (!hex) {
    console.warn(
      '[legacy-import] No OJOR_E2EE_MASTER_KEY_HEX — writing encodeDevField (dev:). Set hex to match target PC keyring for v1.',
    );
    return encodeDevField;
  }
  const key = await importAesKeyFromHex(hex);
  return (plain: string) => encryptField(plain, key);
}
