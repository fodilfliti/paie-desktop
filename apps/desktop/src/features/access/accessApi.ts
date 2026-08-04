/**
 * Epic K — remote access check / blocks (HMAC; live sync only).
 *
 * Offline policy: if last successful check was blocked → stay blocked;
 * otherwise allow with unreachable banner (payroll continuity).
 */
import { isLiveSyncMode } from '@paie/shared';
import { createApiClient } from '../../services/apiClient';
import { resolveRuntimeSyncConfig } from '../sync/runtimeConfig';

const CACHE_MS = 30_000;
const LAST_KEY = 'ojordesk.access.lastCheck.v1';

export interface AccessCheckResult {
  ok: boolean;
  blocked: boolean;
  institutionLocked: boolean;
  reason: string | null;
  lockUntil: string | null;
  clientIp: string | null;
  /** Server unreachable — UI may show banner when not blocked. */
  unreachable: boolean;
  /** Live sync not active — check skipped. */
  skipped: boolean;
  message: string;
  checkedAt: string;
}

export interface AccessBlockRow {
  id: string;
  ip: string | null;
  deviceId: string | null;
  reason: string | null;
  blockedBy: string | null;
  createdAt: string;
  clearedAt: string | null;
  clearedBy: string | null;
  active: boolean;
}

export interface InstitutionLockInfo {
  lockUntil: string;
  reason: string | null;
  setBy: string | null;
  updatedAt?: string;
  active: boolean;
}

type StoredLast = {
  blocked: boolean;
  institutionLocked: boolean;
  reason: string | null;
  lockUntil: string | null;
  clientIp: string | null;
  checkedAt: string;
};

let memCache: { at: number; result: AccessCheckResult } | null = null;
const listeners = new Set<(r: AccessCheckResult) => void>();

export function subscribeAccessCheck(fn: (r: AccessCheckResult) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit(r: AccessCheckResult) {
  for (const fn of listeners) {
    try {
      fn(r);
    } catch {
      /* ignore */
    }
  }
}

function readLast(): StoredLast | null {
  try {
    const raw = localStorage.getItem(LAST_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StoredLast;
  } catch {
    return null;
  }
}

function writeLast(r: AccessCheckResult) {
  if (r.unreachable || r.skipped) return;
  const payload: StoredLast = {
    blocked: r.blocked,
    institutionLocked: r.institutionLocked,
    reason: r.reason,
    lockUntil: r.lockUntil,
    clientIp: r.clientIp,
    checkedAt: r.checkedAt,
  };
  try {
    localStorage.setItem(LAST_KEY, JSON.stringify(payload));
  } catch {
    /* ignore */
  }
}

function fromStored(last: StoredLast, unreachable: boolean): AccessCheckResult {
  return {
    ok: !last.blocked,
    blocked: last.blocked,
    institutionLocked: last.institutionLocked,
    reason: last.reason,
    lockUntil: last.lockUntil,
    clientIp: last.clientIp,
    unreachable,
    skipped: false,
    message: unreachable ? 'server-unreachable' : 'cached',
    checkedAt: last.checkedAt,
  };
}

async function liveClient() {
  const cfg = await resolveRuntimeSyncConfig();
  if (!isLiveSyncMode(cfg.deployMode) || !cfg.syncBaseUrl) {
    return { cfg, client: null as ReturnType<typeof createApiClient> | null };
  }
  if (!cfg.hmacAppSecret) {
    return { cfg, client: null };
  }
  return {
    cfg,
    client: createApiClient({
      getBaseUrl: () => cfg.syncBaseUrl,
      getAppSecret: () => cfg.hmacAppSecret,
    }),
  };
}

/**
 * Phone-home access check. Cache ~30s unless `force`.
 * Standalone / non-live → skipped (ok).
 */
export async function checkAccess(opts?: { force?: boolean }): Promise<AccessCheckResult> {
  const force = Boolean(opts?.force);
  const now = Date.now();
  if (!force && memCache && now - memCache.at < CACHE_MS) {
    return memCache.result;
  }

  const checkedAt = new Date().toISOString();
  try {
    const { cfg, client } = await liveClient();
    if (!client) {
      const result: AccessCheckResult = {
        ok: true,
        blocked: false,
        institutionLocked: false,
        reason: null,
        lockUntil: null,
        clientIp: null,
        unreachable: false,
        skipped: true,
        message: 'standalone',
        checkedAt,
      };
      memCache = { at: now, result };
      emit(result);
      return result;
    }

    const res = (await client.accessCheck(cfg.institutionId, cfg.deviceId)) as {
      ok?: boolean;
      blocked?: boolean;
      institutionLocked?: boolean;
      reason?: string | null;
      lockUntil?: string | null;
      clientIp?: string | null;
    };

    const result: AccessCheckResult = {
      ok: Boolean(res.ok ?? !res.blocked),
      blocked: Boolean(res.blocked),
      institutionLocked: Boolean(res.institutionLocked),
      reason: res.reason ?? null,
      lockUntil: res.lockUntil ?? null,
      clientIp: res.clientIp ?? null,
      unreachable: false,
      skipped: false,
      message: 'ok',
      checkedAt,
    };
    writeLast(result);
    memCache = { at: now, result };
    emit(result);
    return result;
  } catch (e) {
    const last = readLast();
    if (last?.blocked || last?.institutionLocked) {
      const result = fromStored(
        { ...last, blocked: true },
        true,
      );
      result.message = e instanceof Error ? e.message : String(e);
      memCache = { at: now, result };
      emit(result);
      return result;
    }
    const result: AccessCheckResult = {
      ok: true,
      blocked: false,
      institutionLocked: false,
      reason: null,
      lockUntil: null,
      clientIp: last?.clientIp ?? null,
      unreachable: true,
      skipped: false,
      message: e instanceof Error ? e.message : String(e),
      checkedAt,
    };
    memCache = { at: now, result };
    emit(result);
    return result;
  }
}

export function getCachedAccessCheck(): AccessCheckResult | null {
  return memCache?.result ?? null;
}

export async function listAccessBlocks(includeCleared = false): Promise<{
  ok: boolean;
  blocks: AccessBlockRow[];
  institutionLock: InstitutionLockInfo | null;
  message: string;
}> {
  try {
    const { cfg, client } = await liveClient();
    if (!client) {
      return { ok: false, blocks: [], institutionLock: null, message: 'not-live' };
    }
    const res = (await client.accessBlocks(cfg.institutionId, includeCleared)) as {
      blocks?: AccessBlockRow[];
      institutionLock?: InstitutionLockInfo | null;
    };
    return {
      ok: true,
      blocks: res.blocks ?? [],
      institutionLock: res.institutionLock ?? null,
      message: 'ok',
    };
  } catch (e) {
    return {
      ok: false,
      blocks: [],
      institutionLock: null,
      message: e instanceof Error ? e.message : String(e),
    };
  }
}

export async function createAccessBlock(opts: {
  ip?: string | null;
  deviceId?: string | null;
  reason?: string | null;
  actorUsername: string;
}): Promise<{ ok: boolean; message: string }> {
  try {
    const { cfg, client } = await liveClient();
    if (!client) return { ok: false, message: 'not-live' };
    await client.createAccessBlock({
      institutionId: cfg.institutionId,
      ip: opts.ip,
      deviceId: opts.deviceId,
      reason: opts.reason,
      actorUsername: opts.actorUsername,
    });
    memCache = null;
    return { ok: true, message: 'ok' };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
}

export async function clearAccessBlock(
  id: string,
  actorUsername: string,
): Promise<{ ok: boolean; message: string }> {
  try {
    const { cfg, client } = await liveClient();
    if (!client) return { ok: false, message: 'not-live' };
    await client.clearAccessBlock(id, {
      institutionId: cfg.institutionId,
      actorUsername,
    });
    memCache = null;
    return { ok: true, message: 'ok' };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
}

export async function setInstitutionLock(opts: {
  lockUntil: string;
  reason?: string | null;
  actorUsername: string;
}): Promise<{ ok: boolean; message: string }> {
  try {
    const { cfg, client } = await liveClient();
    if (!client) return { ok: false, message: 'not-live' };
    await client.setInstitutionLock({
      institutionId: cfg.institutionId,
      lockUntil: opts.lockUntil,
      reason: opts.reason,
      actorUsername: opts.actorUsername,
    });
    memCache = null;
    return { ok: true, message: 'ok' };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
}

export async function clearInstitutionLock(
  actorUsername: string,
): Promise<{ ok: boolean; message: string }> {
  try {
    const { cfg, client } = await liveClient();
    if (!client) return { ok: false, message: 'not-live' };
    await client.clearInstitutionLock({
      institutionId: cfg.institutionId,
      actorUsername,
    });
    memCache = null;
    return { ok: true, message: 'ok' };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
}
