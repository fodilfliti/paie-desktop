/**
 * Load institutional PDF header from app_settings (syncable).
 */
import { queryAll } from '../../db/client';
import {
  ORG_SETTING_KEY_LIST,
  resolveOrgHeader,
  type OrgHeader,
} from '@paie/shared';

export async function loadOrgHeader(): Promise<OrgHeader> {
  const rows = await queryAll<{ key: string; value_plain: string | null }>(
    `SELECT key, value_plain FROM app_settings
     WHERE is_deleted=0 AND key LIKE 'org.%'`,
  );
  const map: Record<string, string | null> = {};
  for (const r of rows) {
    if (ORG_SETTING_KEY_LIST.includes(r.key as (typeof ORG_SETTING_KEY_LIST)[number])) {
      map[r.key] = r.value_plain;
    } else if (r.key.startsWith('org.')) {
      map[r.key] = r.value_plain;
    }
  }
  return resolveOrgHeader(map);
}
