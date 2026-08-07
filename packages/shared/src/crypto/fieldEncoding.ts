/**
 * Local `*_enc` column registry + format helpers (plain / `dev:` / `v1.`).
 * Desktop encrypt/decrypt uses Web Crypto; these helpers stay sync for tests + normalize.
 */
import { isDevCiphertext, isV1Ciphertext } from './aesGcm';
import { decodeDevField } from '../legacy/applyBatch';

/** Tables/columns that store sensitive amounts or bank refs as `*_enc`. */
export const LOCAL_ENC_COLUMNS: Readonly<Record<string, readonly string[]>> = {
  payslips: [
    'base_salary_enc',
    'iep_enc',
    'gross_enc',
    'ss_enc',
    'taxable_enc',
    'irg_enc',
    'net_enc',
  ],
  payslip_lines: ['amount_enc'],
  employees: ['bank_account_enc'],
  employee_bonuses: ['amount_enc'],
  payroll_aggregates: [
    'total_net_enc',
    'total_ss_enc',
    'total_irg_enc',
    'total_gross_enc',
  ],
};

export function encColumnsForTable(table: string): readonly string[] {
  return LOCAL_ENC_COLUMNS[table] ?? [];
}

/** True when value looks like local field ciphertext (`v1.` or `dev:`). */
export function isEncipheredFieldValue(value: string | null | undefined): boolean {
  if (value == null || value === '') return false;
  return isV1Ciphertext(value) || isDevCiphertext(value);
}

/**
 * Sync plain extraction for non-`v1.` values.
 * `v1.` cannot be decoded here — returns null so callers use async decrypt.
 */
export function toPlainFieldValueSync(value: string | null | undefined): string | null {
  if (value == null || value === '') return null;
  if (isV1Ciphertext(value)) return null;
  if (isDevCiphertext(value)) {
    const plain = decodeDevField(value);
    return plain === '' ? null : plain;
  }
  return value;
}
