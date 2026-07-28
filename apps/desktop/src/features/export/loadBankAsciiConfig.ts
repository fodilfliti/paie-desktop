/**
 * Load CCP/Trésor ASCII export settings from app_settings.
 */
import { queryAll } from '../../db/client';
import {
  resolveBankAsciiConfig,
  type BankAsciiExportConfig,
} from '@paie/shared';

export async function loadBankAsciiConfig(): Promise<BankAsciiExportConfig> {
  const rows = await queryAll<{ key: string; value_plain: string | null }>(
    `SELECT key, value_plain FROM app_settings
     WHERE is_deleted=0 AND key LIKE 'export.%'`,
  );
  const map: Record<string, string | null> = {};
  for (const r of rows) {
    map[r.key] = r.value_plain;
  }
  return resolveBankAsciiConfig(map);
}
