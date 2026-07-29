/**
 * One-shot: re-encrypt `dev:` columns to AES-GCM `v1.` using the OS keyring key.
 */
import { decodeDevField, encryptField, isDevCiphertext } from '@paie/shared';
import { queryAll, runSql } from '../db/client';
import { resolveE2eeAesKey } from '../secrets/keyring';

const PAYSLIP_ENC_COLS = [
  'base_salary_enc',
  'iep_enc',
  'gross_enc',
  'ss_enc',
  'taxable_enc',
  'irg_enc',
  'net_enc',
] as const;

async function upgradeCell(
  table: string,
  id: string,
  col: string,
  value: string,
  key: CryptoKey,
  now: string,
): Promise<boolean> {
  if (!isDevCiphertext(value)) return false;
  const plain = decodeDevField(value);
  const next = await encryptField(plain, key);
  await runSql(`UPDATE ${table} SET ${col}=?, updated_at=? WHERE id=?`, [next, now, id]);
  return true;
}

/** @returns number of cells migrated */
export async function migrateDevFieldsToV1(): Promise<number> {
  const key = await resolveE2eeAesKey();
  if (!key) throw new Error('E2EE key unavailable (keyring / env)');

  const now = new Date().toISOString();
  let count = 0;

  const slips = await queryAll<Record<string, string | null>>(
    `SELECT id, ${PAYSLIP_ENC_COLS.join(', ')} FROM payslips WHERE is_deleted=0`,
  );
  for (const row of slips) {
    for (const col of PAYSLIP_ENC_COLS) {
      const v = row[col];
      if (typeof v === 'string' && (await upgradeCell('payslips', String(row.id), col, v, key, now))) {
        count += 1;
      }
    }
  }

  const lines = await queryAll<{ id: string; amount_enc: string | null }>(
    `SELECT id, amount_enc FROM payslip_lines WHERE is_deleted=0`,
  );
  for (const row of lines) {
    if (
      row.amount_enc &&
      (await upgradeCell('payslip_lines', row.id, 'amount_enc', row.amount_enc, key, now))
    ) {
      count += 1;
    }
  }

  const emps = await queryAll<{ id: string; bank_account_enc: string | null }>(
    `SELECT id, bank_account_enc FROM employees WHERE is_deleted=0 AND bank_account_enc IS NOT NULL`,
  );
  for (const row of emps) {
    if (
      row.bank_account_enc &&
      (await upgradeCell('employees', row.id, 'bank_account_enc', row.bank_account_enc, key, now))
    ) {
      count += 1;
    }
  }

  return count;
}
