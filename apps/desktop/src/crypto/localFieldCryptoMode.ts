/**
 * Runtime local field-crypto mode: app_settings (DB) wins; env bootstrap seeds when missing.
 */
import {
  APP_SETTING_KEYS,
  localFieldCryptoSettingValue,
  parseLocalFieldCrypto,
} from '@paie/shared';
import { desktopBootstrap } from '../config/env';
import { queryAll, runSql } from '../db/client';

let cached: boolean | null = null;
let ensurePromise: Promise<boolean> | null = null;

function invalidateLocalFieldCryptoCache(): void {
  cached = null;
}

async function readSettingRaw(): Promise<string | null> {
  const rows = await queryAll<{ value_plain: string | null }>(
    `SELECT value_plain FROM app_settings WHERE key=? AND is_deleted=0 LIMIT 1`,
    [APP_SETTING_KEYS.localFieldCrypto],
  );
  return rows[0]?.value_plain ?? null;
}

async function writeSetting(enabled: boolean, synced = false): Promise<void> {
  const now = new Date().toISOString();
  const value = localFieldCryptoSettingValue(enabled);
  const existing = await queryAll<{ id: string }>(
    `SELECT id FROM app_settings WHERE key=? AND is_deleted=0 LIMIT 1`,
    [APP_SETTING_KEYS.localFieldCrypto],
  );
  if (existing[0]) {
    await runSql(
      `UPDATE app_settings SET value_plain=?, updated_at=?, is_synced=? WHERE id=?`,
      [value, now, synced ? 1 : 0, existing[0].id],
    );
  } else {
    await runSql(
      `INSERT INTO app_settings (id, key, value_plain, created_at, updated_at, is_deleted, is_synced)
       VALUES (?, ?, ?, ?, ?, 0, ?)`,
      [
        crypto.randomUUID(),
        APP_SETTING_KEYS.localFieldCrypto,
        value,
        now,
        now,
        synced ? 1 : 0,
      ],
    );
  }
  cached = enabled;
}

/**
 * Ensure `local_field_crypto` exists (seed from Vite/CLI bootstrap, default off).
 * @returns current enabled flag
 */
export async function ensureLocalFieldCryptoSetting(): Promise<boolean> {
  if (cached != null) return cached;
  if (ensurePromise) return ensurePromise;
  ensurePromise = (async () => {
    const raw = await readSettingRaw();
    if (raw != null && raw.trim() !== '') {
      cached = parseLocalFieldCrypto(raw, false);
      return cached;
    }
    const seed = desktopBootstrap.localFieldCrypto;
    await writeSetting(seed, false);
    return seed;
  })().finally(() => {
    ensurePromise = null;
  });
  return ensurePromise;
}

/** Current mode (reads DB once, then cache). */
export async function isLocalFieldCryptoEnabled(): Promise<boolean> {
  return ensureLocalFieldCryptoSetting();
}

/** Update setting + cache only (caller runs cell migration). */
export async function persistLocalFieldCryptoSetting(enabled: boolean): Promise<void> {
  await writeSetting(enabled, false);
}

/** After USB restore / external DB swap — drop cache so next read hits DB. */
export function resetLocalFieldCryptoCache(): void {
  invalidateLocalFieldCryptoCache();
}

/** Test helper */
export function _setLocalFieldCryptoCacheForTests(value: boolean | null): void {
  cached = value;
}
