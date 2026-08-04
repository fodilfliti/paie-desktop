/**
 * Load Trésor dossier print meta from app_settings.
 */
import { queryAll } from '../../db/client';
import {
  TRESOR_SETTING_KEY_LIST,
  resolveTresorMeta,
  type TresorMeta,
} from '@paie/shared';

export async function loadTresorMeta(): Promise<TresorMeta> {
  const rows = await queryAll<{ key: string; value_plain: string | null }>(
    `SELECT key, value_plain FROM app_settings
     WHERE is_deleted=0 AND (key LIKE 'tresor.%' OR key = 'export.ordonnateur_code')`,
  );
  const map: Record<string, string | null> = {};
  for (const r of rows) {
    if (
      TRESOR_SETTING_KEY_LIST.includes(r.key as (typeof TRESOR_SETTING_KEY_LIST)[number]) ||
      r.key === 'export.ordonnateur_code'
    ) {
      map[r.key] = r.value_plain;
    }
  }
  return resolveTresorMeta(map);
}
