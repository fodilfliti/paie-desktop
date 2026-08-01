/**
 * Background cloud sync worker — never blocks UI.
 * Drain loops push batches until outbox empty; progress is subscribe-able.
 */
import {
  APP_SETTING_KEYS,
  type PushBatch,
  type PushResponse,
  type PullResponse,
  type RehydrateRequest,
  type RehydrateResponse,
  type SyncServerStatus,
} from '@paie/shared';
import { createApiClient } from '../../services/apiClient';
import { queryAll, runSql } from '../../db/client';
import { bootstrapOutboxFromUnsynced, countPendingOutbox } from './enqueue';
import { applyPullRecords } from './applyPull';
import { resolveRuntimeSyncConfig } from './runtimeConfig';

const BATCH_SIZE = 50;
const DEFAULT_INTERVAL_MS = 60_000;
const MAX_DRAIN_ROUNDS = 500;

export type SyncPhase = 'idle' | 'enqueue' | 'push' | 'pull' | 'probe' | 'done' | 'error';

export interface SyncProgress {
  phase: SyncPhase;
  running: boolean;
  pending: number;
  sent: number;
  rejected: number;
  errors: number;
  pulled: number;
  /** Snapshot of pending at drain start (for progress %). */
  totalHint: number;
  message: string;
  updatedAt: string;
}

let timer: ReturnType<typeof setInterval> | null = null;
let running = false;
let cancelDrain = false;
let lastStatus: { at: string; ok: boolean; message: string } | null = null;

let progress: SyncProgress = {
  phase: 'idle',
  running: false,
  pending: 0,
  sent: 0,
  rejected: 0,
  errors: 0,
  pulled: 0,
  totalHint: 0,
  message: '',
  updatedAt: new Date().toISOString(),
};

type ProgressListener = (p: SyncProgress) => void;
const listeners = new Set<ProgressListener>();

/** UI snapshot: keep running=true while the drain lock is held (survives remount / probe). */
function snapshotProgress(): SyncProgress {
  return {
    ...progress,
    running: progress.running || running,
  };
}

function setProgress(partial: Partial<SyncProgress>): void {
  progress = {
    ...progress,
    ...partial,
    updatedAt: new Date().toISOString(),
  };
  const snap = snapshotProgress();
  for (const fn of listeners) {
    try {
      fn(snap);
    } catch {
      /* ignore listener errors */
    }
  }
}

export function getSyncProgress(): SyncProgress {
  return snapshotProgress();
}

/** True while a drain/bootstrap/rehydrate holds the sync lock. */
export function isSyncRunning(): boolean {
  return running;
}

/**
 * If HMR / crash left UI with running=true but lock is free, clear progress.
 * Safe to call when opening Admin settings.
 */
export function resetStaleSyncProgress(): void {
  if (!running && progress.running) {
    setProgress({
      phase: progress.phase === 'error' ? 'error' : 'idle',
      running: false,
      message: progress.phase === 'error' ? progress.message : '',
    });
  }
}

export function subscribeSyncProgress(fn: ProgressListener): () => void {
  listeners.add(fn);
  fn(snapshotProgress());
  return () => {
    listeners.delete(fn);
  };
}

export function getLastSyncStatus(): typeof lastStatus {
  return lastStatus;
}

/** Request stop after current push batch (drain loops check this). */
export function requestCancelSyncDrain(): void {
  if (!running) return;
  cancelDrain = true;
  setProgress({
    message: 'cancel-requested',
  });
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
  const res = (await client.push(batch)) as PushResponse;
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
          await runSql(`UPDATE ${ack.entityTable} SET is_synced=1 WHERE id=?`, [ack.entityId]);
        } catch {
          /* table may not match */
        }
      }
    } else {
      rejected += 1;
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
  const cursorRows = await queryAll<{ value_plain: string | null }>(
    `SELECT value_plain FROM app_settings WHERE key=? AND is_deleted=0 LIMIT 1`,
    ['sync_pull_since'],
  );
  const since = (
    cursorRows[0]?.value_plain ||
    sinceRows[0]?.value_plain ||
    '1970-01-01T00:00:00.000Z'
  ).trim();

  const client = makeClient(cfg);
  const res = (await client.pull(since, { institutionId: cfg.institutionId })) as PullResponse;
  const result = await applyPullRecords(res.records ?? []);
  if (res.nextSince) {
    await upsertSetting('sync_pull_since', res.nextSince);
  }
  return { applied: result.applied };
}

export interface SyncDrainOptions {
  /** Pull before push (URL switch merge). */
  pullFirst?: boolean;
  /** Skip final pull after drain. */
  skipPull?: boolean;
  maxRounds?: number;
}

/**
 * Loop push batches until outbox empty (or cancel / max rounds), then optional pull.
 */
export async function runSyncDrain(
  opts: SyncDrainOptions = {},
): Promise<{ message: string; ok: boolean }> {
  if (running) {
    return { ok: false, message: 'sync-busy' };
  }
  running = true;
  cancelDrain = false;
  let sent = 0;
  let rejected = 0;
  let errors = 0;
  let pulled = 0;

  try {
    const cfg = await resolveRuntimeSyncConfig();
    if (!cfg.cloudSyncEnabled) {
      const pending = await countPendingOutbox();
      const msg =
        cfg.deployMode === 'cloud_pending'
          ? `outbox-only pending=${pending}`
          : 'sync-disabled';
      setProgress({
        phase: 'done',
        running: false,
        pending,
        sent: 0,
        rejected: 0,
        errors: 0,
        pulled: 0,
        message: msg,
      });
      await recordStatus(true, msg);
      return { ok: true, message: msg };
    }
    if (!cfg.hmacAppSecret) {
      setProgress({
        phase: 'error',
        running: false,
        message: 'missing-hmac-secret',
      });
      await recordStatus(false, 'missing-hmac-secret');
      return { ok: false, message: 'missing-hmac-secret' };
    }

    setProgress({
      phase: 'push',
      running: true,
      sent: 0,
      rejected: 0,
      errors: 0,
      pulled: 0,
      pending: await countPendingOutbox(),
      totalHint: await countPendingOutbox(),
      message: 'draining',
    });
    // refresh totalHint once after possible enqueue inside first push
    {
      const p = await countPendingOutbox();
      setProgress({ pending: p, totalHint: Math.max(progress.totalHint, p) });
    }

    if (opts.pullFirst) {
      setProgress({ phase: 'pull', running: true, message: 'pull-first' });
      const pull = await pullSince();
      pulled += pull.applied;
      setProgress({ phase: 'pull', running: true, pulled, message: `pulled=${pulled}` });
    }

    const maxRounds = opts.maxRounds ?? MAX_DRAIN_ROUNDS;
    for (let round = 0; round < maxRounds; round++) {
      if (cancelDrain) {
        const pending = await countPendingOutbox();
        const msg = `cancelled sent=${sent} rejected=${rejected} pending=${pending}`;
        setProgress({
          phase: 'done',
          running: false,
          pending,
          sent,
          rejected,
          errors,
          pulled,
          message: msg,
        });
        await recordStatus(true, msg);
        return { ok: true, message: msg };
      }

      setProgress({
        phase: 'push',
        running: true,
        pending: await countPendingOutbox(),
      });
      const push = await pushPending();
      sent += push.accepted;
      rejected += push.rejected;
      setProgress({
        phase: 'push',
        running: true,
        sent,
        rejected,
        pending: await countPendingOutbox(),
        message: `round=${round + 1} sent=${sent}`,
      });

      if (push.accepted === 0 && push.rejected === 0) {
        const pending = await countPendingOutbox();
        if (pending === 0) break;
        // Stuck pending (errors?) — stop to avoid infinite loop
        if (push.accepted === 0 && push.rejected === 0 && pending > 0) {
          // try one more enqueue then one push
          await bootstrapOutboxFromUnsynced(500, false);
          const again = await pushPending();
          sent += again.accepted;
          rejected += again.rejected;
          if (again.accepted === 0 && again.rejected === 0) break;
        }
      }
    }

    if (!opts.skipPull) {
      setProgress({ phase: 'pull', running: true, message: 'pull' });
      const pull = await pullSince();
      pulled += pull.applied;
      setProgress({ phase: 'pull', running: true, pulled, message: `pulled=${pulled}` });
    }

    const pending = await countPendingOutbox();
    const msg = `drain sent=${sent} rejected=${rejected} pulled=${pulled} pending=${pending}`;
    setProgress({
      phase: pending > 0 ? 'done' : 'done',
      running: false,
      pending,
      sent,
      rejected,
      errors,
      pulled,
      message: msg,
    });
    await recordStatus(true, msg);
    return { ok: true, message: msg };
  } catch (e) {
    errors += 1;
    const msg = e instanceof Error ? e.message : String(e);
    setProgress({
      phase: 'error',
      running: false,
      sent,
      rejected,
      errors,
      pulled,
      message: msg,
      pending: await countPendingOutbox().catch(() => 0),
    });
    await recordStatus(false, msg);
    return { ok: false, message: msg };
  } finally {
    running = false;
    cancelDrain = false;
  }
}

/** Sync now: drain outbox then pull. */
export async function runSyncCycle(): Promise<{ message: string; ok: boolean }> {
  return runSyncDrain();
}

/** First connect: enqueue all unsynced, drain until empty, pull. Never wipes local DB. */
export async function bootstrapFirstConnect(): Promise<{ message: string; ok: boolean }> {
  if (running) return { ok: false, message: 'sync-busy' };
  running = true;
  cancelDrain = false;
  try {
    setProgress({
      phase: 'enqueue',
      running: true,
      sent: 0,
      rejected: 0,
      errors: 0,
      pulled: 0,
      pending: 0,
      message: 'enqueue',
    });
    const n = await bootstrapOutboxFromUnsynced(2000, true);
    const pending = await countPendingOutbox();
    setProgress({
      pending,
      totalHint: pending,
      message: `enqueued=${n}`,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    setProgress({ phase: 'error', running: false, message: msg });
    running = false;
    return { ok: false, message: msg };
  }
  running = false;
  const cycle = await runSyncDrain();
  return {
    ok: cycle.ok,
    message: `bootstrap; ${cycle.message}`,
  };
}

/** After URL save when remote already has data: pull then drain push. */
export async function mergeWithServer(): Promise<{ message: string; ok: boolean }> {
  return runSyncDrain({ pullFirst: true });
}

/**
 * Probe remote sync store (empty vs syncedBefore).
 * Does not touch drain progress UI — Admin uses return value for server status only.
 */
export async function probeSyncServer(
  overrideUrl?: string,
): Promise<{ ok: boolean; status?: SyncServerStatus; message: string }> {
  try {
    const cfg = await resolveRuntimeSyncConfig();
    const baseUrl = (overrideUrl ?? cfg.syncBaseUrl).trim();
    if (!baseUrl) return { ok: false, message: 'missing-sync-url' };
    if (!cfg.hmacAppSecret) return { ok: false, message: 'missing-hmac-secret' };

    const client = createApiClient({
      getBaseUrl: () => baseUrl,
      getAppSecret: () => cfg.hmacAppSecret,
    });
    const status = (await client.status(cfg.institutionId)) as SyncServerStatus;
    return { ok: true, status, message: status.syncedBefore ? 'has_data' : 'empty' };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, message: msg };
  }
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
    setProgress({ phase: 'pull', running: true, message: 'rehydrate' });
    const body: RehydrateRequest = {
      institutionId: cfg.institutionId,
      deviceId: cfg.deviceId,
    };
    const client = makeClient(cfg);
    const res = (await client.rehydrate(body)) as RehydrateResponse;
    const result = await applyPullRecords(res.records ?? []);
    const msg = `rehydrate count=${res.count ?? result.applied} applied=${result.applied} skipped=${result.skipped}`;
    setProgress({
      phase: 'done',
      running: false,
      pulled: result.applied,
      message: msg,
    });
    await recordStatus(true, msg);
    if (res.serverTime) {
      await upsertSetting('sync_pull_since', res.serverTime);
    }
    return { ok: true, message: msg };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    setProgress({ phase: 'error', running: false, message: msg });
    await recordStatus(false, msg);
    return { ok: false, message: msg };
  } finally {
    running = false;
  }
}

/** Start interval worker when cloud_active + sync_auto (all roles). */
export function startSyncWorker(intervalMs = DEFAULT_INTERVAL_MS): void {
  stopSyncWorker();
  void (async () => {
    const cfg = await resolveRuntimeSyncConfig();
    if (!cfg.cloudSyncEnabled || !cfg.syncAuto) return;
    timer = setInterval(() => {
      void runSyncDrain();
    }, intervalMs);
    void runSyncDrain();
  })();
}

export function stopSyncWorker(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

/** Persist sync_auto and start/stop worker. Disabling also cancels in-flight drain after current batch. */
export async function setSyncAutoEnabled(enabled: boolean): Promise<void> {
  await upsertSetting(APP_SETTING_KEYS.syncAuto, enabled ? 'true' : 'false');
  if (enabled) {
    startSyncWorker();
  } else {
    stopSyncWorker();
    requestCancelSyncDrain();
  }
}
