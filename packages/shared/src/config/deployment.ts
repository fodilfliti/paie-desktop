/**
 * Deployment / sync mode constants shared by desktop + server.
 * Runtime values come from env bootstrap → keyring → app_settings (hidden admin).
 */

export const DEPLOY_MODES = [
  'standalone',
  'cloud_pending',
  'cloud_active',
  'lan_hub',
] as const;

export type DeployMode = (typeof DEPLOY_MODES)[number];

export const DEFAULT_DEPLOY_MODE: DeployMode = 'standalone';

/** Keys stored in SQLite `app_settings` (plain or enc). */
export const APP_SETTING_KEYS = {
  deployMode: 'deploy_mode',
  syncBaseUrl: 'sync_base_url',
  institutionId: 'institution_id',
  deviceId: 'device_id',
  deviceLabel: 'device_label',
  syncAuto: 'sync_auto',
  hmacSecretRef: 'hmac_secret_ref',
  e2eeKeyRef: 'e2ee_key_ref',
  lastSyncAt: 'last_sync_at',
  lastSyncError: 'last_sync_error',
  hiddenAdminSeeded: 'hidden_admin_seeded',
  /** When true, accountant role may create/edit workers (personnel CRUD). Default false. */
  accountantCanEditPersonnel: 'accountant_can_edit_personnel',
} as const;

export type AppSettingKey = (typeof APP_SETTING_KEYS)[keyof typeof APP_SETTING_KEYS];

export function isDeployMode(value: string): value is DeployMode {
  return (DEPLOY_MODES as readonly string[]).includes(value);
}

export function parseDeployMode(
  value: string | undefined | null,
  fallback: DeployMode = DEFAULT_DEPLOY_MODE,
): DeployMode {
  if (!value) return fallback;
  const normalized = value.trim().toLowerCase();
  return isDeployMode(normalized) ? normalized : fallback;
}

/** Whether outbox should accumulate changes for later upload. */
export function shouldQueueOutbox(mode: DeployMode): boolean {
  return mode === 'cloud_pending' || mode === 'cloud_active' || mode === 'lan_hub';
}

/**
 * Live HTTP sync (push/pull) — public/cPanel cloud or office LAN hub.
 * Same P5 envelope; only the URL / reachability differs.
 */
export function isLiveSyncMode(mode: DeployMode): boolean {
  return mode === 'cloud_active' || mode === 'lan_hub';
}

/** Whether background HTTP sync is allowed. */
export function isCloudSyncEnabled(mode: DeployMode): boolean {
  return isLiveSyncMode(mode);
}

/** Whether hidden super may change mode/URL at runtime in Admin UI. */
export function allowsUiModeOverride(flag: boolean | undefined): boolean {
  return flag !== false;
}
