/**
 * Enqueue full-row AES-GCM envelopes into offline_outbox (cloud_pending / cloud_active).
 * Skips local-only app logins (hidden super / ojor_super).
 */
import {
  encryptSyncPayload,
  isLocalOnlyUsername,
  isSyncTable,
  SYNC_TABLES,
  type SyncOp,
  type SyncTable,
} from '@paie/shared';
import { desktopBootstrap } from '../../config/env';
import { resolveE2eeAesKey } from '../../secrets/keyring';
import { queryAll, runSql } from '../../db/client';
import { resolveRuntimeSyncConfig } from './runtimeConfig';
import { notifyDataChanged } from '../windows/detailEvents';

function nowIso(): string {
  return new Date().toISOString();
}

function localOnlyNames(): string[] {
  const hidden = desktopBootstrap.hiddenAdminUsername.trim();
  return hidden ? [hidden] : ['ojor_super'];
}

async function loadRow(
  table: SyncTable,
  entityId: string,
): Promise<Record<string, unknown> | null> {
  const rows = await queryAll<Record<string, unknown>>(
    `SELECT * FROM ${table} WHERE id=? LIMIT 1`,
    [entityId],
  );
  return rows[0] ?? null;
}

async function shouldSkipLocalOnlyUser(
  table: SyncTable,
  entityId: string,
  row: Record<string, unknown> | null,
): Promise<boolean> {
  const names = localOnlyNames();
  if (table === 'users') {
    const username = row ? String(row.username ?? '') : '';
    if (username && isLocalOnlyUsername(username, names)) return true;
    return false;
  }
  if (table === 'user_roles') {
    const userId = row ? String(row.user_id ?? '') : '';
    const id = userId || entityId;
    if (!userId && !row) {
      // delete envelope without row — look up role link then user
      const links = await queryAll<{ user_id: string }>(
        `SELECT user_id FROM user_roles WHERE id=? LIMIT 1`,
        [entityId],
      );
      if (!links[0]) return false;
      const users = await queryAll<{ username: string }>(
        `SELECT username FROM users WHERE id=? LIMIT 1`,
        [links[0].user_id],
      );
      return isLocalOnlyUsername(users[0]?.username, names);
    }
    const uid = userId || id;
    const users = await queryAll<{ username: string }>(
      `SELECT username FROM users WHERE id=? LIMIT 1`,
      [uid],
    );
    return isLocalOnlyUsername(users[0]?.username, names);
  }
  return false;
}

/**
 * Encrypt and queue one entity. No-op when standalone or E2EE key missing.
 * Soft-deleted local rows become `op=delete` envelopes.
 */
export async function enqueueEntity(
  table: string,
  entityId: string,
  preferredOp?: SyncOp,
): Promise<boolean> {
  if (!isSyncTable(table)) return false;

  const cfg = await resolveRuntimeSyncConfig();
  if (!cfg.queueOutbox) return false;

  const key = await resolveE2eeAesKey();
  if (!key) {
    console.warn('[OjorDesk] sync enqueue skipped: no E2EE key');
    return false;
  }

  const row = await loadRow(table, entityId);
  if (await shouldSkipLocalOnlyUser(table, entityId, row)) {
    // Keep local-only accounts marked synced so bootstrap does not loop.
    if (row) {
      try {
        await runSql(`UPDATE ${table} SET is_synced=1 WHERE id=?`, [entityId]);
      } catch {
        /* ignore */
      }
    }
    return false;
  }

  let op: SyncOp = preferredOp ?? 'upsert';
  let payload: Record<string, unknown>;
  let updatedAtSource: string;

  if (!row) {
    op = 'delete';
    updatedAtSource = nowIso();
    payload = { id: entityId, is_deleted: 1, updated_at: updatedAtSource };
  } else {
    const deleted = Number(row.is_deleted ?? 0) === 1;
    if (deleted) op = 'delete';
    updatedAtSource = String(row.updated_at ?? nowIso());
    payload = { ...row };
  }

  const payloadEnc = await encryptSyncPayload(payload, key);
  const id = crypto.randomUUID();
  const ts = nowIso();

  // Collapse pending unsynced outbox rows for same entity
  await runSql(
    `UPDATE offline_outbox SET is_synced=1, updated_at=?
     WHERE entity_table=? AND entity_id=? AND is_synced=0 AND is_deleted=0`,
    [ts, table, entityId],
  );

  await runSql(
    `INSERT INTO offline_outbox (
      id, entity_table, entity_id, op, payload_enc, updated_at_source,
      device_id, created_at, updated_at, is_deleted, is_synced
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`,
    [id, table, entityId, op, payloadEnc, updatedAtSource, cfg.deviceId, ts, ts],
  );

  return true;
}

/** Fire-and-forget enqueue after CRUD (never throw into UI). */
export function notifyEntityChanged(table: string, entityId: string, op?: SyncOp): void {
  void enqueueEntity(table, entityId, op).catch((e) => {
    console.warn('[OjorDesk] enqueue failed', table, entityId, e);
  });
}

/**
 * Mark row unsynced and enqueue (use after UPDATE/INSERT on sync tables).
 */
export async function afterMutation(
  table: string,
  entityId: string,
  op?: SyncOp,
): Promise<void> {
  if (!isSyncTable(table)) return;
  try {
    await runSql(`UPDATE ${table} SET is_synced=0 WHERE id=?`, [entityId]);
  } catch {
    /* ignore if column missing mid-migration */
  }
  await enqueueEntity(table, entityId, op);
}

/** Non-blocking afterMutation for UI call sites. */
export function scheduleAfterMutation(table: string, entityId: string, op?: SyncOp): void {
  notifyDataChanged(table, entityId);
  void afterMutation(table, entityId, op).catch((e) => {
    console.warn('[OjorDesk] afterMutation failed', table, entityId, e);
  });
}

/**
 * Scan SYNC_TABLES for is_synced=0 and enqueue (bootstrap / before push).
 * When `untilEmpty` is true, repeats until no unsynced rows remain (capped rounds).
 */
export async function bootstrapOutboxFromUnsynced(
  limitPerTable = 500,
  untilEmpty = false,
): Promise<number> {
  const cfg = await resolveRuntimeSyncConfig();
  if (!cfg.queueOutbox) return 0;

  let total = 0;
  let rounds = 0;
  const maxRounds = untilEmpty ? 40 : 1;
  do {
    let count = 0;
    for (const table of SYNC_TABLES) {
      const rows = await queryAll<{ id: string }>(
        `SELECT id FROM ${table} WHERE is_synced=0 LIMIT ?`,
        [limitPerTable],
      );
      for (const r of rows) {
        const ok = await enqueueEntity(table, r.id);
        if (ok) count += 1;
      }
    }
    total += count;
    rounds += 1;
    if (!untilEmpty || count === 0) break;
  } while (rounds < maxRounds);

  return total;
}

export async function countPendingOutbox(): Promise<number> {
  const rows = await queryAll<{ n: number }>(
    `SELECT COUNT(*) AS n FROM offline_outbox WHERE is_synced=0 AND is_deleted=0`,
  );
  return Number(rows[0]?.n ?? 0);
}
