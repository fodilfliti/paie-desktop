import {
  allowsUiModeOverride,
  isCloudSyncEnabled,
  parseDeployMode,
  shouldQueueOutbox,
  type DeployMode,
} from '@paie/shared';

/**
 * Bootstrap config from Vite env (`apps/desktop/.env`).
 * Hidden admin / app_settings override these at runtime (see STRATEGY §8).
 *
 * Copy `apps/desktop/.env.example` → `.env` and change VITE_OJOR_DEPLOY_MODE
 * to switch modes without rebuilding code.
 */

export interface DesktopBootstrapConfig {
  deployMode: DeployMode;
  syncBaseUrl: string;
  institutionId: string;
  deviceLabel: string;
  hmacAppSecret: string;
  e2eeMasterKeyHex: string;
  hiddenAdminUsername: string;
  hiddenAdminPassword: string;
  syncAuto: boolean;
  allowModeOverrideInUi: boolean;
  /** Derived helpers */
  queueOutbox: boolean;
  cloudSyncEnabled: boolean;
}

function env(key: string): string | undefined {
  const meta = import.meta as ImportMeta & { env?: Record<string, string | undefined> };
  return meta.env?.[key];
}

function boolEnv(key: string, fallback: boolean): boolean {
  const raw = env(key);
  if (raw === undefined || raw === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(raw.trim().toLowerCase());
}

export function loadDesktopBootstrapConfig(): DesktopBootstrapConfig {
  const deployMode = parseDeployMode(env('VITE_OJOR_DEPLOY_MODE'), 'cloud_pending');
  const allowModeOverrideInUi = allowsUiModeOverride(
    boolEnv('VITE_OJOR_ALLOW_MODE_OVERRIDE_IN_UI', true),
  );

  return {
    deployMode,
    syncBaseUrl: (env('VITE_OJOR_SYNC_BASE_URL') ?? '').trim(),
    institutionId: (env('VITE_OJOR_INSTITUTION_ID') ?? 'wilaya-local-dev').trim(),
    deviceLabel: (env('VITE_OJOR_DEVICE_LABEL') ?? 'dev-pc').trim(),
    hmacAppSecret: (env('VITE_OJOR_HMAC_APP_SECRET') ?? '').trim(),
    e2eeMasterKeyHex: (env('VITE_OJOR_E2EE_MASTER_KEY_HEX') ?? '').trim(),
    hiddenAdminUsername: (env('VITE_OJOR_HIDDEN_ADMIN_USERNAME') ?? 'ojor_super').trim(),
    hiddenAdminPassword: (env('VITE_OJOR_HIDDEN_ADMIN_PASSWORD') ?? '').trim(),
    syncAuto: boolEnv('VITE_OJOR_SYNC_AUTO', false),
    allowModeOverrideInUi,
    queueOutbox: shouldQueueOutbox(deployMode),
    cloudSyncEnabled: isCloudSyncEnabled(deployMode),
  };
}

/** Singleton for UI / sync feature until app_settings overlay is wired. */
export const desktopBootstrap = loadDesktopBootstrapConfig();
