/**
 * Load Trésor dossier print meta + hawala counter from app_settings.
 */
import { queryAll, runSql } from '../../db/client';
import {
  TRESOR_SETTING_KEY_LIST,
  TRESOR_SETTING_KEYS,
  resolveTresorMeta,
  resolveTresorHawala,
  serializeTresorIdentityVisibility,
  tresorHawalaPersistMap,
  type TresorMeta,
  type TresorHawalaState,
  type TresorIdentityVisibilityMap,
} from '@paie/shared';
import { scheduleAfterMutation } from '../sync';

async function loadSettingsMap(): Promise<Record<string, string | null>> {
  const rows = await queryAll<{ key: string; value_plain: string | null }>(
    `SELECT key, value_plain FROM app_settings
     WHERE is_deleted=0 AND (key LIKE 'tresor.%' OR key = 'export.ordonnateur_code')`,
  );
  const map: Record<string, string | null> = {};
  for (const r of rows) {
    map[r.key] = r.value_plain;
  }
  return map;
}

export async function loadTresorMeta(): Promise<TresorMeta> {
  const map = await loadSettingsMap();
  const filtered: Record<string, string | null> = {};
  for (const key of TRESOR_SETTING_KEY_LIST) {
    if (map[key] != null) filtered[key] = map[key];
  }
  if (map['export.ordonnateur_code'] != null) {
    filtered['export.ordonnateur_code'] = map['export.ordonnateur_code'];
  }
  return resolveTresorMeta(filtered);
}

export async function loadTresorHawala(fiscalYear: number): Promise<TresorHawalaState> {
  const map = await loadSettingsMap();
  return resolveTresorHawala(map, fiscalYear);
}

async function upsertSetting(key: string, value: string) {
  const existing = await queryAll<{ id: string }>(
    `SELECT id FROM app_settings WHERE key=? AND is_deleted=0 LIMIT 1`,
    [key],
  );
  const now = new Date().toISOString();
  let settingId: string;
  if (existing[0]) {
    settingId = existing[0].id;
    await runSql(`UPDATE app_settings SET value_plain=?, updated_at=?, is_synced=0 WHERE id=?`, [
      value,
      now,
      settingId,
    ]);
  } else {
    settingId = crypto.randomUUID();
    await runSql(
      `INSERT INTO app_settings (id, key, value_plain, created_at, updated_at, is_deleted, is_synced)
       VALUES (?, ?, ?, ?, ?, 0, 0)`,
      [settingId, key, value, now, now],
    );
  }
  scheduleAfterMutation('app_settings', settingId);
}

/** Persist next hawala after a successful dossier print (TX4). */
export async function persistTresorHawala(state: TresorHawalaState): Promise<void> {
  const map = tresorHawalaPersistMap(state);
  for (const [key, value] of Object.entries(map)) {
    await upsertSetting(key, value);
  }
}

/** Persist per-report RIT/NIF visibility in app_settings (DB). */
export async function saveTresorIdentityVisibility(
  map: TresorIdentityVisibilityMap,
): Promise<void> {
  await upsertSetting(
    TRESOR_SETTING_KEYS.identityVisibility,
    serializeTresorIdentityVisibility(map),
  );
}

export { TRESOR_SETTING_KEYS };
