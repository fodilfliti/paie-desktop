import {
  allowsUiModeOverride,
  isCloudSyncEnabled,
  parseAllowBddImport,
  parseDeployMode,
  parseLocalFieldCrypto,
  shouldQueueOutbox,
  type DeployMode,
} from '@paie/shared';
import { getDevOptionOverride } from './devOptions';

/**
 * Bootstrap config from Vite env (`apps/desktop/.env` / `.env.production`).
 * Hidden admin / app_settings override these at runtime (see STRATEGY §8).
 *
 * Prefer CLI (no file edit): `npm run ojor -- env set --mode … --host …`
 * or one-shot flags on `app` / `build`. Copy `.env.example` → `.env` for daily **dev**.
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
  /** Show migrate / legacy pull (dev, flag, or hidden super). */
  showAdvancedTools: boolean;
  /**
   * Show التصاريح التنظيمية + الحالات المصفوفة والالتزام in Paie menu.
   * Default false (hidden for accountants until ready).
   * Env: `VITE_OJOR_SHOW_REGULATORY_PAGES=0|1`.
   */
  showRegulatoryPages: boolean;
  /**
   * Show سند الإيرادات — تفصيل العمال (per-worker CNAS list).
   * Default false — keep only the aggregate سند الإيرادات.
   * Env: `VITE_OJOR_SHOW_CNAS_DETAIL=0|1`.
   */
  showCnasDetailReport: boolean;
  /**
   * Seed for `app_settings.local_field_crypto` when missing (default false = plaintext).
   * Env: `VITE_OJOR_LOCAL_FIELD_CRYPTO=0|1`. CLI: `--encrypt-local`.
   */
  localFieldCrypto: boolean;
  /**
   * Allow Paradox + SQL Server BDD import (single gate). Default true.
   * Env: `VITE_OJOR_ALLOW_BDD_IMPORT`. CLI: `--allow-bdd-import` / `--no-allow-bdd-import`.
   */
  allowBddImport: boolean;
  /** Derived helpers */
  queueOutbox: boolean;
  cloudSyncEnabled: boolean;
}

// Must stay a literal `import.meta.env` — Vite only inlines it in prod builds when written this way.
const VITE_ENV = import.meta.env as unknown as Record<string, string | undefined>;

function env(key: string): string | undefined {
  return VITE_ENV[key];
}

function boolEnv(key: string, fallback: boolean): boolean {
  const raw = env(key);
  if (raw === undefined || raw === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(raw.trim().toLowerCase());
}

export function loadDesktopBootstrapConfig(): DesktopBootstrapConfig {
  const deployMode = parseDeployMode(env('VITE_OJOR_DEPLOY_MODE'), 'standalone');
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
    showAdvancedTools: boolEnv('VITE_OJOR_SHOW_ADVANCED_TOOLS', false),
    showRegulatoryPages: boolEnv('VITE_OJOR_SHOW_REGULATORY_PAGES', false),
    showCnasDetailReport: boolEnv('VITE_OJOR_SHOW_CNAS_DETAIL', false),
    localFieldCrypto: parseLocalFieldCrypto(env('VITE_OJOR_LOCAL_FIELD_CRYPTO'), false),
    allowBddImport: parseAllowBddImport(env('VITE_OJOR_ALLOW_BDD_IMPORT'), true),
    queueOutbox: shouldQueueOutbox(deployMode),
    cloudSyncEnabled: isCloudSyncEnabled(deployMode),
  };
}

/** Singleton bootstrap from Vite env. Prefer `resolveRuntimeSyncConfig()` for sync. */
export const desktopBootstrap = loadDesktopBootstrapConfig();

/**
 * Advanced admin tools (field migrate, legacy SQL pull).
 * Visible in Vite DEV, when `VITE_OJOR_SHOW_ADVANCED_TOOLS=true`, or for hidden super username.
 */
export function showAdvancedAdminTools(username?: string | null): boolean {
  const override = getDevOptionOverride('showAdvancedTools');
  if (override !== undefined) return override;
  if (import.meta.env.DEV) return true;
  if (desktopBootstrap.showAdvancedTools) return true;
  return isHiddenSuperUsername(username);
}

/**
 * التصاريح التنظيمية + الحالات المصفوفة / بطاقة الالتزام.
 * Hidden by default; enable with `VITE_OJOR_SHOW_REGULATORY_PAGES=true`.
 */
export function showRegulatoryPayrollPages(): boolean {
  const override = getDevOptionOverride('showRegulatoryPages');
  if (override !== undefined) return override;
  return desktopBootstrap.showRegulatoryPages;
}

/**
 * سند الإيرادات — تفصيل العمال (worker list + CNAS amounts).
 * Hidden by default; enable with `VITE_OJOR_SHOW_CNAS_DETAIL=true`.
 */
export function showCnasDetailReport(): boolean {
  const override = getDevOptionOverride('showCnasDetailReport');
  if (override !== undefined) return override;
  return desktopBootstrap.showCnasDetailReport;
}

/**
 * Paradox + SQL Server BDD import gate.
 */
export function isBddImportAllowed(): boolean {
  const override = getDevOptionOverride('allowBddImport');
  if (override !== undefined) return override;
  return desktopBootstrap.allowBddImport;
}

/** Hidden / super login (`ojor_super` or `VITE_OJOR_HIDDEN_ADMIN_USERNAME`) — local-only control plane. */
export function isHiddenSuperUsername(username?: string | null): boolean {
  const hidden = desktopBootstrap.hiddenAdminUsername.trim();
  return Boolean(username && hidden && username === hidden);
}

/**
 * May change deploy mode + sync URL in Admin UI.
 * Only hidden super, and only when `VITE_OJOR_ALLOW_MODE_OVERRIDE_IN_UI` is not false.
 * Regular `admin` cannot change mode later (super "backdoor" stays locked).
 */
export function canOverrideDeployModeInUi(username?: string | null): boolean {
  return desktopBootstrap.allowModeOverrideInUi && isHiddenSuperUsername(username);
}
