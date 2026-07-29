/**
 * Runtime deploy/sync config: app_settings → env bootstrap → defaults.
 */
import {
  APP_SETTING_KEYS,
  isCloudSyncEnabled,
  parseDeployMode,
  shouldQueueOutbox,
  type DeployMode,
} from '@paie/shared';
import { desktopBootstrap } from '../../config/env';
import { queryAll, runSql } from '../../db/client';

export interface RuntimeSyncConfig {
  deployMode: DeployMode;
  syncBaseUrl: string;
  institutionId: string;
  deviceId: string;
  deviceLabel: string;
  hmacAppSecret: string;
  syncAuto: boolean;
  queueOutbox: boolean;
  cloudSyncEnabled: boolean;
}

function newDeviceId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `dev-${Date.now()}`;
  }
}

/**
 * Resolve sync settings from SQLite with env fallbacks.
 * Ensures `device_id` exists in app_settings when missing.
 */
export async function resolveRuntimeSyncConfig(): Promise<RuntimeSyncConfig> {
  const rows = await queryAll<{ key: string; value_plain: string | null }>(
    `SELECT key, value_plain FROM app_settings WHERE is_deleted=0`,
  );
  const map = new Map<string, string>();
  for (const r of rows) {
    if (r.value_plain != null && r.value_plain !== '') {
      map.set(r.key, r.value_plain);
    }
  }

  const deployMode = parseDeployMode(
    map.get(APP_SETTING_KEYS.deployMode),
    desktopBootstrap.deployMode,
  );
  const syncBaseUrl = (
    map.get(APP_SETTING_KEYS.syncBaseUrl) ?? desktopBootstrap.syncBaseUrl
  ).trim();
  const institutionId = (
    map.get(APP_SETTING_KEYS.institutionId) ?? desktopBootstrap.institutionId
  ).trim();
  const deviceLabel = (
    map.get(APP_SETTING_KEYS.deviceLabel) ?? desktopBootstrap.deviceLabel
  ).trim();

  let deviceId = (map.get(APP_SETTING_KEYS.deviceId) ?? '').trim();
  if (!deviceId) {
    deviceId = newDeviceId();
    const now = new Date().toISOString();
    await runSql(
      `INSERT INTO app_settings (id, key, value_plain, created_at, updated_at, is_deleted, is_synced)
       VALUES (?, ?, ?, ?, ?, 0, 0)`,
      [crypto.randomUUID(), APP_SETTING_KEYS.deviceId, deviceId, now, now],
    );
  }

  const syncAutoRaw = map.get(APP_SETTING_KEYS.syncAuto);
  const syncAuto =
    syncAutoRaw != null
      ? ['1', 'true', 'yes', 'on'].includes(syncAutoRaw.trim().toLowerCase())
      : desktopBootstrap.syncAuto;

  return {
    deployMode,
    syncBaseUrl,
    institutionId,
    deviceId,
    deviceLabel,
    hmacAppSecret: desktopBootstrap.hmacAppSecret,
    syncAuto,
    queueOutbox: shouldQueueOutbox(deployMode),
    cloudSyncEnabled: isCloudSyncEnabled(deployMode) && Boolean(syncBaseUrl),
  };
}
