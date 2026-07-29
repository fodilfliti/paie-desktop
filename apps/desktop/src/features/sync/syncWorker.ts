/**
 * Background cloud sync worker — never blocks UI.
 */
import {
  APP_SETTING_KEYS,
  type PushBatch,
  type PushResponse,
  type PullResponse,
  type RehydrateRequest,
  type RehydrateResponse,
} from '@paie/shared';
import { createApiClient } from '../../services/apiClient';
import { queryAll, runSql } from '../../db/client';
import { bootstrapOutboxFromUnsynced, countPendingOutbox } from './enqueue';
import { applyPullRecords } from './applyPull';
import { resolveRuntimeSyncConfig } from './runtimeConfig';

const BATCH_SIZE = 50;
const DEFAULT_INTERVAL_MS = 60_000;

let timer: ReturnType<typeof setInterval> | null = null;
let running = false;
let lastStatus: { at: string; ok: boolean; message: string } | null = null;

export function getLastSyncStatus(): typeof lastStatus {
  return lastStatus;
}

async function upsertSetting(key: string, value: string): Promise<void> {
  const existing = await queryAll<{ id: string }>(
    `SELECT id FROM app_settings WHERE key=? AND is_deleted=0 LIMIT 1`,
    [key],
  );
  const now = new Date().toISOString();
  if (existing[0]) {
    await runSql(
      `UPDATE app_settings SET value_plain=?, updated_at=?, is_synced=0 WHERE id=?`,
      [value, now, existing[0].id],
    );
  } else {
    await runSql(
      `INSERT INTO app_settings (id, key, value_plain, created_at, updated_at, is_deleted, is_synced)
       VALUES (?, ?, ?, ?, ?, 0, 0)`,
      [crypto.randomUUID(), key, value, now, now],
    );
  }
}

async function recordStatus(ok: boolean, message: string): Promise<void> {
  const at = new Date().toISOString();
  lastStatus = { at, ok, message };
  try {
    await upsertSetting(APP_SETTING_KEYS.lastSyncAt, at);
    await upsertSetting(APP_SETTING_KEYS.lastSyncError, ok ? '' : message);
  } catch {
    /* ignore status write failures */
  }
}

function makeClient(cfg: Awaited<ReturnType<typeof resolveRuntimeSyncConfig>>) {
  return createApiClient({
    getBaseUrl: () => cfg.syncBaseUrl,
    getAppSecret: () => cfg.hmacAppSecret,
  });
}

async function pushPending(): Promise<{ accepted: number; rejected: number }> {
  const cfg = await resolveRuntimeSyncConfig();
  if (!cfg.cloudSyncEnabled || !cfg.hmacAppSecret) {
    return { accepted: 0, rejected: 0 };
  }

  await bootstrapOutboxFromUnsynced();

  const rows = await queryAll<{
    id: string;
    entity_table: string;
    entity_id: string;
    op: 'upsert' | 'delete';
    payload_enc: string;
    updated_at_source: string;
    device_id: string | null;
  }>(
    `SELECT id, entity_table, entity_id, op, payload_enc, updated_at_source, device_id
     FROM offline_outbox
     WHERE is_synced=0 AND is_deleted=0
     ORDER BY updated_at_source ASC
     LIMIT ?`,
    [BATCH_SIZE],
  );

  if (rows.length === 0) return { accepted: 0, rejected: 0 };

  const batch: PushBatch = {
    institutionId: cfg.institutionId,
    deviceId: cfg.deviceId,
    items: rows.map((r) => ({
      outboxId: r.id,
      institutionId: cfg.institutionId,
      entityTable: r.entity_table,
      entityId: r.entity_id,
      op: r.op,
      updatedAt: r.updated_at_source,
      deviceId: r.device_id ?? cfg.deviceId,
      payloadEnc: r.payload_enc,
    })),
  };

  const client = makeClient(cfg);
  const res = await client.push(batch) as PushResponse;
  let accepted = 0;
  let rejected = 0;
  const now = new Date().toISOString();

  for (const ack of res.results ?? []) {
    if (ack.status === 'accepted') {
      accepted += 1;
      await runSql(`UPDATE offline_outbox SET is_synced=1, updated_at=? WHERE id=?`, [
        now,
        ack.outboxId,
      ]);
      if (ack.entityTable && ack.entityId) {
        try {
          await runSql(
            `UPDATE ${ack.entityTable} SET is_synced=1 WHERE id=?`,
            [ack.entityId],
          );
        } catch {
          /* table may not match */
        }
      }
    } else {
      rejected += 1;
      // Stale: still mark outbox synced so we don't loop forever; local wins already on server
      if (ack.status === 'rejected_stale') {
        await runSql(`UPDATE offline_outbox SET is_synced=1, updated_at=? WHERE id=?`, [
          now,
          ack.outboxId,
        ]);
      }
    }
  }

  return { accepted, rejected };
}

async function pullSince(): Promise<{ applied: number }> {
  const cfg = await resolveRuntimeSyncConfig();
  if (!cfg.cloudSyncEnabled || !cfg.hmacAppSecret) {
    return { applied: 0 };
  }

  const sinceRows = await queryAll<{ value_plain: string | null }>(
    `SELECT value_plain FROM app_settings WHERE key=? AND is_deleted=0 LIMIT 1`,
    [APP_SETTING_KEYS.lastSyncAt],
  );
  // Use a dedicated pull cursor if present; fall back to epoch
  const cursorRows = await queryAll<{ value_plain: string | null }>(
    `SELECT value_plain FROM app_settings WHERE key=? AND is_deleted=0 LIMIT 1`,
    ['sync_pull_since'],
  );
  const since = (cursorRows[0]?.value_plain || sinceRows[0]?.value_plain || '1970-01-01T00:00:00.000Z').trim();

  const client = makeClient(cfg);
  const res = (await client.pull(since, { institutionId: cfg.institutionId })) as PullResponse;
  const result = await applyPullRecords(res.records ?? []);
  if (res.nextSince) {
    await upsertSetting('sync_pull_since', res.nextSince);
  }
  return { applied: result.applied };
}

/** One full push+pull cycle. Safe to call from Admin "Sync now". */
export async function runSyncCycle(): Promise<{ message: string; ok: boolean }> {
  if (running) {
    return { ok: false, message: 'sync-busy' };
  }
  running = true;
  try {
    const cfg = await resolveRuntimeSyncConfig();
    if (!cfg.cloudSyncEnabled) {
      const pending = await countPendingOutbox();
      const msg =
        cfg.deployMode === 'cloud_pending'
          ? `outbox-only pending=${pending}`
          : 'sync-disabled';
      await recordStatus(true, msg);
      return { ok: true, message: msg };
    }
    if (!cfg.hmacAppSecret) {
      await recordStatus(false, 'missing-hmac-secret');
      return { ok: false, message: 'missing-hmac-secret' };
    }

    const push = await pushPending();
    const pull = await pullSince();
    const msg = `push accepted=${push.accepted} rejected=${push.rejected}; pull applied=${pull.applied}`;
    await recordStatus(true, msg);
    return { ok: true, message: msg };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await recordStatus(false, msg);
    return { ok: false, message: msg };
  } finally {
    running = false;
  }
}

/** First connect: enqueue all unsynced then push+pull. Never wipes local DB. */
export async function bootstrapFirstConnect(): Promise<{ message: string; ok: boolean }> {
  const n = await bootstrapOutboxFromUnsynced(2000);
  const cycle = await runSyncCycle();
  return {
    ok: cycle.ok,
    message: `bootstrap enqueued=${n}; ${cycle.message}`,
  };
}

/** Rehydrate from server (second PC / recovery). Does not delete local rows first. */
export async function rehydrateFromServer(): Promise<{ message: string; ok: boolean }> {
  if (running) return { ok: false, message: 'sync-busy' };
  running = true;
  try {
    const cfg = await resolveRuntimeSyncConfig();
    if (!cfg.cloudSyncEnabled || !cfg.hmacAppSecret) {
      return { ok: false, message: 'sync-disabled' };
    }
    const body: RehydrateRequest = {
      institutionId: cfg.institutionId,
      deviceId: cfg.deviceId,
    };
    const client = makeClient(cfg);
    const res = (await client.rehydrate(body)) as RehydrateResponse;
    const result = await applyPullRecords(res.records ?? []);
    const msg = `rehydrate count=${res.count ?? result.applied} applied=${result.applied} skipped=${result.skipped}`;
    await recordStatus(true, msg);
    if (res.serverTime) {
      await upsertSetting('sync_pull_since', res.serverTime);
    }
    return { ok: true, message: msg };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await recordStatus(false, msg);
    return { ok: false, message: msg };
  } finally {
    running = false;
  }
}

/** Start interval worker when cloud_active + sync_auto. */
export function startSyncWorker(intervalMs = DEFAULT_INTERVAL_MS): void {
  stopSyncWorker();
  void (async () => {
    const cfg = await resolveRuntimeSyncConfig();
    if (!cfg.cloudSyncEnabled || !cfg.syncAuto) return;
    timer = setInterval(() => {
      void runSyncCycle();
    }, intervalMs);
    // Kick once soon after login
    void runSyncCycle();
  })();
}

export function stopSyncWorker(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
