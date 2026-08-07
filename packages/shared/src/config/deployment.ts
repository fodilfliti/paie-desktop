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
  /**
   * Local field encryption for `*_enc` columns (`0` off / `1` on).
   * Default off — plaintext in those columns for calc/report speed.
   */
  localFieldCrypto: 'local_field_crypto',
} as const;

export type AppSettingKey = (typeof APP_SETTING_KEYS)[keyof typeof APP_SETTING_KEYS];

/** Default: local field crypto off (plaintext in `*_enc` columns). */
export const DEFAULT_LOCAL_FIELD_CRYPTO = false;

/** Parse app_settings / env value for local field crypto (`0`/`1`/`true`/`false`). */
export function parseLocalFieldCrypto(
  value: string | undefined | null,
  fallback: boolean = DEFAULT_LOCAL_FIELD_CRYPTO,
): boolean {
  if (value == null || value.trim() === '') return fallback;
  const v = value.trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(v)) return true;
  if (['0', 'false', 'no', 'off'].includes(v)) return false;
  return fallback;
}

export function localFieldCryptoSettingValue(enabled: boolean): '0' | '1' {
  return enabled ? '1' : '0';
}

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
