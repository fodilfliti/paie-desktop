/**
 * Portable JSON pack for report default strings (direction, accounts, LOLF, …).
 * Export on one PC → edit/share → import on another.
 */
import {
  ORG_SETTING_KEY_LIST,
  type OrgSettingKey,
} from './orgHeader';
import {
  TRESOR_SETTING_KEY_LIST,
  type TresorSettingKey,
} from './tresorSettings';
import { EXPORT_SETTING_KEYS } from '../payroll/bankAsciiExport';

export const REPORT_DEFAULTS_KIND = 'ojordesk.report-defaults' as const;
export const REPORT_DEFAULTS_VERSION = 1 as const;

/** Keys allowed in the pack (org.* + tresor.* + export CCP/Trésor accounts). */
export const REPORT_DEFAULTS_KEYS: readonly string[] = [
  ...ORG_SETTING_KEY_LIST,
  ...TRESOR_SETTING_KEY_LIST,
  EXPORT_SETTING_KEYS.ordonnateurCode,
  EXPORT_SETTING_KEYS.ccpDebit,
  EXPORT_SETTING_KEYS.tresorDebit,
];

const ALLOWED = new Set(REPORT_DEFAULTS_KEYS);

export type ReportDefaultsPack = {
  kind: typeof REPORT_DEFAULTS_KIND;
  version: typeof REPORT_DEFAULTS_VERSION;
  exportedAt: string;
  /** Flat app_settings key → value (strings only). */
  settings: Record<string, string>;
};

export type ReportDefaultsParseResult =
  | { ok: true; pack: ReportDefaultsPack; applied: Record<string, string> }
  | { ok: false; error: string };

/** Build a pack from current org + tresor drafts / DB map. */
export function buildReportDefaultsPack(
  settings: Record<string, string | null | undefined>,
  exportedAt = new Date().toISOString(),
): ReportDefaultsPack {
  const out: Record<string, string> = {};
  for (const key of REPORT_DEFAULTS_KEYS) {
    const raw = settings[key];
    if (raw == null) continue;
    out[key] = String(raw);
  }
  return {
    kind: REPORT_DEFAULTS_KIND,
    version: REPORT_DEFAULTS_VERSION,
    exportedAt,
    settings: out,
  };
}

export function stringifyReportDefaultsPack(pack: ReportDefaultsPack): string {
  return `${JSON.stringify(pack, null, 2)}\n`;
}

/**
 * Parse JSON text; keep only known report keys.
 * Unknown keys are ignored (forward-compatible).
 */
export function parseReportDefaultsPack(text: string): ReportDefaultsParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'invalid_json' };
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'invalid_shape' };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.kind != null && obj.kind !== REPORT_DEFAULTS_KIND) {
    return { ok: false, error: 'wrong_kind' };
  }
  const settingsRaw = obj.settings;
  if (!settingsRaw || typeof settingsRaw !== 'object' || Array.isArray(settingsRaw)) {
    return { ok: false, error: 'missing_settings' };
  }
  const applied: Record<string, string> = {};
  for (const [k, v] of Object.entries(settingsRaw as Record<string, unknown>)) {
    if (!ALLOWED.has(k)) continue;
    if (v == null) continue;
    applied[k] = String(v);
  }
  if (Object.keys(applied).length === 0) {
    return { ok: false, error: 'empty_settings' };
  }
  const version =
    typeof obj.version === 'number' && Number.isFinite(obj.version)
      ? (obj.version as number)
      : REPORT_DEFAULTS_VERSION;
  const exportedAt =
    typeof obj.exportedAt === 'string' && obj.exportedAt.trim()
      ? obj.exportedAt
      : new Date().toISOString();
  return {
    ok: true,
    pack: {
      kind: REPORT_DEFAULTS_KIND,
      version: version as typeof REPORT_DEFAULTS_VERSION,
      exportedAt,
      settings: applied,
    },
    applied,
  };
}

/** Split applied map into org keys vs tresor (+ ordonnateur) keys. */
export function splitReportDefaultsApplied(applied: Record<string, string>): {
  org: Partial<Record<OrgSettingKey, string>>;
  tresor: Record<string, string>;
} {
  const org: Partial<Record<OrgSettingKey, string>> = {};
  const tresor: Record<string, string> = {};
  const orgSet = new Set<string>(ORG_SETTING_KEY_LIST);
  const tresorSet = new Set<string>([
    ...TRESOR_SETTING_KEY_LIST,
    EXPORT_SETTING_KEYS.ordonnateurCode,
    EXPORT_SETTING_KEYS.ccpDebit,
    EXPORT_SETTING_KEYS.tresorDebit,
  ]);
  for (const [k, v] of Object.entries(applied)) {
    if (orgSet.has(k)) org[k as OrgSettingKey] = v;
    else if (tresorSet.has(k)) tresor[k] = v;
  }
  return { org, tresor };
}

export type { OrgSettingKey, TresorSettingKey };
