/**
 * Migrate all local `*_enc` columns between plaintext and AES-GCM `v1.`.
 */
import {
  APP_SETTING_KEYS,
  encColumnsForTable,
  isEncipheredFieldValue,
  isV1Ciphertext,
  LOCAL_ENC_COLUMNS,
  localFieldCryptoSettingValue,
} from '@paie/shared';
import { queryAll, runSql } from '../db/client';
import { scheduleAfterMutation } from '../features/sync/enqueue';
import { resolveE2eeAesKey } from '../secrets/keyring';
import { encodePlainForLocalMode, toPlainFieldValue } from './fieldCrypto';
import {
  isLocalFieldCryptoEnabled,
  persistLocalFieldCryptoSetting,
  resetLocalFieldCryptoCache,
} from './localFieldCryptoMode';

export type FieldCryptoMigrateProgress = {
  table: string;
  processed: number;
  updated: number;
};

export type SetLocalFieldCryptoOptions = {
  onProgress?: (p: FieldCryptoMigrateProgress) => void;
};

async function tableExists(table: string): Promise<boolean> {
  const rows = await queryAll<{ name: string }>(
    `SELECT name FROM sqlite_master WHERE type='table' AND name=? LIMIT 1`,
    [table],
  );
  return Boolean(rows[0]);
}

/**
 * Rewrite one cell to match target mode. Returns true if value changed.
 * Already-matching formats are left alone (avoids re-IV on every pull).
 */
export async function normalizeEncCell(
  value: string | null | undefined,
  enabled: boolean,
): Promise<{ next: string | null; changed: boolean }> {
  if (value == null || value === '') return { next: value ?? null, changed: false };

  if (enabled) {
    if (isV1Ciphertext(value)) return { next: value, changed: false };
    const plain = await toPlainFieldValue(value);
    if (plain == null) return { next: value, changed: false };
    const next = await encodePlainForLocalMode(plain, true);
    return { next, changed: next !== value };
  }

  if (!isEncipheredFieldValue(value)) return { next: value, changed: false };
  const plain = await toPlainFieldValue(value);
  if (plain == null) return { next: value, changed: false };
  return { next: plain, changed: plain !== value };
}

/** Normalize all known `*_enc` keys on a sync/pull row object (mutates + returns). */
export async function normalizeRowEncFields(
  table: string,
  row: Record<string, unknown>,
  enabled?: boolean,
): Promise<Record<string, unknown>> {
  const cols = encColumnsForTable(table);
  if (cols.length === 0) return row;
  const mode = enabled ?? (await isLocalFieldCryptoEnabled());
  for (const col of cols) {
    if (!(col in row)) continue;
    const raw = row[col];
    if (typeof raw !== 'string') continue;
    const { next } = await normalizeEncCell(raw, mode);
    row[col] = next;
  }
  return row;
}

async function migrateTable(
  table: string,
  cols: readonly string[],
  enabled: boolean,
  onProgress?: (p: FieldCryptoMigrateProgress) => void,
): Promise<{ cells: number; rows: number }> {
  if (!(await tableExists(table))) return { cells: 0, rows: 0 };
  const selectCols = ['id', ...cols].join(', ');
  const rows = await queryAll<Record<string, string | null>>(
    `SELECT ${selectCols} FROM ${table}`,
  );
  const now = new Date().toISOString();
  let cells = 0;
  let touchedRows = 0;
  let processed = 0;

  for (const row of rows) {
    processed += 1;
    const id = String(row.id);
    const sets: string[] = [];
    const params: unknown[] = [];
    let rowChanged = false;

    for (const col of cols) {
      const v = row[col];
      if (typeof v !== 'string' || v === '') continue;
      const { next, changed } = await normalizeEncCell(v, enabled);
      if (!changed || next == null) continue;
      sets.push(`${col}=?`);
      params.push(next);
      cells += 1;
      rowChanged = true;
    }

    if (rowChanged) {
      sets.push('updated_at=?', 'is_synced=0');
      params.push(now, id);
      await runSql(`UPDATE ${table} SET ${sets.join(', ')} WHERE id=?`, params);
      scheduleAfterMutation(table, id);
      touchedRows += 1;
    }

    onProgress?.({ table, processed, updated: touchedRows });
  }

  return { cells, rows: touchedRows };
}

export type SetLocalFieldCryptoResult = {
  cellsUpdated: number;
  rowsTouched: number;
  enabled: boolean;
};

/**
 * Switch local field crypto on/off and rewrite all known `*_enc` columns.
 * Enabling requires an E2EE key.
 */
export async function setLocalFieldCrypto(
  enabled: boolean,
  opts?: SetLocalFieldCryptoOptions,
): Promise<SetLocalFieldCryptoResult> {
  if (enabled) {
    const key = await resolveE2eeAesKey();
    if (!key) {
      throw new Error(
        'Cannot enable local field encryption: E2EE key unavailable (keyring / env hex)',
      );
    }
  }

  let cellsUpdated = 0;
  let rowsTouched = 0;

  for (const [table, cols] of Object.entries(LOCAL_ENC_COLUMNS)) {
    const r = await migrateTable(table, cols, enabled, opts?.onProgress);
    cellsUpdated += r.cells;
    rowsTouched += r.rows;
  }

  await persistLocalFieldCryptoSetting(enabled);

  const settingRows = await queryAll<{ id: string }>(
    `SELECT id FROM app_settings WHERE key=? AND is_deleted=0 LIMIT 1`,
    [APP_SETTING_KEYS.localFieldCrypto],
  );
  if (settingRows[0]) {
    scheduleAfterMutation('app_settings', settingRows[0].id);
  }

  return { cellsUpdated, rowsTouched, enabled };
}

/** One-shot: enable crypto and migrate (replaces old migrateDevFieldsToV1). */
export async function migrateDevFieldsToV1(): Promise<number> {
  const result = await setLocalFieldCrypto(true);
  return result.cellsUpdated;
}

/**
 * After USB restore: if stored mode disagrees with cell formats, rewrite to match setting.
 * @returns cells updated, or 0 if already consistent / nothing to do
 */
export async function healLocalFieldCryptoAfterRestore(): Promise<number> {
  resetLocalFieldCryptoCache();
  const enabled = await isLocalFieldCryptoEnabled();

  // Quick scan: any mismatch?
  let needsHeal = false;
  for (const [table, cols] of Object.entries(LOCAL_ENC_COLUMNS)) {
    if (!(await tableExists(table))) continue;
    for (const col of cols) {
      if (enabled) {
        // expect ciphertexts; plain values need encrypt
        const plains = await queryAll<{ n: number }>(
          `SELECT COUNT(*) AS n FROM ${table}
           WHERE ${col} IS NOT NULL AND ${col}!=''
             AND ${col} NOT LIKE 'v1.%' AND ${col} NOT LIKE 'dev:%'
           LIMIT 1`,
        );
        if (Number(plains[0]?.n) > 0) {
          needsHeal = true;
          break;
        }
      } else {
        const ciphers = await queryAll<{ n: number }>(
          `SELECT COUNT(*) AS n FROM ${table}
           WHERE ${col} IS NOT NULL AND (${col} LIKE 'v1.%' OR ${col} LIKE 'dev:%')
           LIMIT 1`,
        );
        if (Number(ciphers[0]?.n) > 0) {
          needsHeal = true;
          break;
        }
      }
    }
    if (needsHeal) break;
  }

  if (!needsHeal) return 0;
  if (enabled) {
    const key = await resolveE2eeAesKey();
    if (!key) {
      console.warn(
        '[OjorDesk] restore heal skipped: local_field_crypto=on but E2EE key missing',
      );
      return 0;
    }
  }
  const result = await setLocalFieldCrypto(enabled);
  return result.cellsUpdated;
}

/** Detect whether any enciphered cells remain while mode is off (or reverse). */
export async function describeLocalFieldCryptoHealth(): Promise<{
  enabled: boolean;
  setting: string;
  mismatchedSample: boolean;
}> {
  const enabled = await isLocalFieldCryptoEnabled();
  let mismatchedSample = false;
  outer: for (const [table, cols] of Object.entries(LOCAL_ENC_COLUMNS)) {
    if (!(await tableExists(table))) continue;
    const selectCols = cols.join(', ');
    const rows = await queryAll<Record<string, string | null>>(
      `SELECT ${selectCols} FROM ${table} LIMIT 40`,
    );
    for (const row of rows) {
      for (const col of cols) {
        const v = row[col];
        if (typeof v !== 'string' || !v) continue;
        const enc = isEncipheredFieldValue(v);
        if (enabled && !enc) {
          mismatchedSample = true;
          break outer;
        }
        if (!enabled && enc) {
          mismatchedSample = true;
          break outer;
        }
      }
    }
  }
  return {
    enabled,
    setting: localFieldCryptoSettingValue(enabled),
    mismatchedSample,
  };
}
