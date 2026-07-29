/**
 * Re-export shared AES-GCM field crypto (kept under apps/desktop path for existing imports).
 */
export {
  CryptoService,
  decryptField,
  encryptField,
  encryptSensitiveRecord,
  generateAesKey,
  importAesKeyFromBase64Url,
  isDevCiphertext,
  isV1Ciphertext,
  SENSITIVE_FIELD_KEYS,
  type AesRawKey,
  type SensitiveFieldKey,
} from '@paie/shared';

export { CryptoService as default } from '@paie/shared';
