import { randomUUID } from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import {
  shouldAcceptPush,
  type PushBatch,
  type PushResponse,
  type PullRecord,
  type PullResponse,
  type RehydrateRequest,
  type RehydrateResponse,
  type MediaUploadBody,
} from '@paie/shared';
import type { ServerEnv } from './env.ts';
import { getPool } from './db.ts';
import {
  clientIp,
  evaluateAccess,
  normalizeIp,
  recordSighting,
} from './access.ts';

function institutionAllowed(env: ServerEnv, id: string): boolean {
  if (env.allowedInstitutionIds.length === 0) return true;
  return env.allowedInstitutionIds.includes(id);
}

function respondBlocked(res: Response, evalResult: Awaited<ReturnType<typeof evaluateAccess>>) {
  res.status(403).json({
    error: 'access-blocked',
    ok: false,
    blocked: true,
    institutionLocked: evalResult.institutionLocked,
    reason: evalResult.reason,
    lockUntil: evalResult.lockUntil,
    clientIp: evalResult.clientIp,
  });
}

export function createSyncRouter(env: ServerEnv): Router {
  const router = Router();
  const pool = getPool(env);

  router.get('/api/sync/status', async (req: Request, res: Response) => {
    try {
      const institutionId = String(req.query.institutionId ?? '').trim();
      if (!institutionId) {
        res.status(400).json({ error: 'institutionId-required' });
        return;
      }
      if (!institutionAllowed(env, institutionId)) {
        res.status(403).json({ error: 'institution-not-allowed' });
        return;
      }
      const q = await pool.query<{
        cnt: string;
        oldest: Date | null;
        newest: Date | null;
      }>(
        `SELECT COUNT(*)::text AS cnt,
                MIN(updated_at) AS oldest,
                MAX(updated_at) AS newest
         FROM sync_records WHERE institution_id=$1`,
        [institutionId],
      );
      const row = q.rows[0];
      const recordCount = Number(row?.cnt ?? 0);
      res.json({
        institutionId,
        recordCount,
        syncedBefore: recordCount > 0,
        oldestUpdatedAt: row?.oldest ? row.oldest.toISOString() : null,
        newestUpdatedAt: row?.newest ? row.newest.toISOString() : null,
        serverTime: new Date().toISOString(),
      });
    } catch (e) {
      res.status(500).json({ error: e instanceof Error ? e.message : String(e) });
    }
  });

  /** Devices that appeared in sync_records (not live presence) + last sighted IP. */
  router.get('/api/sync/devices', async (req: Request, res: Response) => {
    try {
      const institutionId = String(req.query.institutionId ?? '').trim();
      if (!institutionId) {
        res.status(400).json({ error: 'institutionId-required' });
        return;
      }
      if (!institutionAllowed(env, institutionId)) {
        res.status(403).json({ error: 'institution-not-allowed' });
        return;
      }
      const q = await pool.query<{
        device_id: string;
        last_seen: Date;
        pushes: string;
        last_ip: string | null;
      }>(
        `SELECT r.device_id,
                MAX(r.updated_at) AS last_seen,
                COUNT(*)::text AS pushes,
                (
                  SELECT s.client_ip FROM access_sightings s
                  WHERE s.institution_id = r.institution_id AND s.device_id = r.device_id
                  LIMIT 1
                ) AS last_ip
         FROM sync_records r
         WHERE r.institution_id=$1 AND r.device_id IS NOT NULL AND TRIM(r.device_id) <> ''
         GROUP BY r.institution_id, r.device_id
         ORDER BY last_seen DESC`,
        [institutionId],
      );
      // Also include sightings without sync pushes yet
      const sightQ = await pool.query<{
        device_id: string;
        client_ip: string;
        last_seen: Date;
      }>(
        `SELECT device_id, client_ip, last_seen FROM access_sightings
         WHERE institution_id=$1
         ORDER BY last_seen DESC`,
        [institutionId],
      );
      const byDevice = new Map<
        string,
        { deviceId: string; lastSeen: string; pushes: number; lastIp: string | null }
      >();
      for (const r of q.rows) {
        byDevice.set(r.device_id, {
          deviceId: r.device_id,
          lastSeen: r.last_seen.toISOString(),
          pushes: Number(r.pushes ?? 0),
          lastIp: r.last_ip,
        });
      }
      for (const s of sightQ.rows) {
        const existing = byDevice.get(s.device_id);
        if (existing) {
          if (!existing.lastIp) existing.lastIp = s.client_ip;
          if (new Date(s.last_seen) > new Date(existing.lastSeen)) {
            existing.lastSeen = s.last_seen.toISOString();
          }
        } else {
          byDevice.set(s.device_id, {
            deviceId: s.device_id,
            lastSeen: s.last_seen.toISOString(),
            pushes: 0,
            lastIp: s.client_ip,
          });
        }
      }
      res.json({
        institutionId,
        devices: [...byDevice.values()].sort((a, b) =>
          a.lastSeen < b.lastSeen ? 1 : -1,
        ),
        serverTime: new Date().toISOString(),
      });
    } catch (e) {
      res.status(500).json({ error: e instanceof Error ? e.message : String(e) });
    }
  });

  router.post('/api/sync/push', async (req: Request, res: Response) => {
    try {
      const batch = req.body as PushBatch;
      if (!batch?.institutionId || !Array.isArray(batch.items)) {
        res.status(400).json({ error: 'bad-batch' });
        return;
      }
      if (!institutionAllowed(env, batch.institutionId)) {
        res.status(403).json({ error: 'institution-not-allowed' });
        return;
      }

      const ip = clientIp(req);
      const deviceId = String(batch.deviceId ?? batch.items[0]?.deviceId ?? '').trim();
      if (deviceId) {
        await recordSighting(pool, batch.institutionId, deviceId, ip).catch(() => {});
      }
      const access = await evaluateAccess(pool, {
        institutionId: batch.institutionId,
        deviceId,
        clientIp: ip,
      });
      if (access.blocked) {
        respondBlocked(res, access);
        return;
      }

      const results: PushResponse['results'] = [];
      for (const item of batch.items) {
        try {
          const existing = await pool.query<{ updated_at: Date }>(
            `SELECT updated_at FROM sync_records
             WHERE institution_id=$1 AND entity_table=$2 AND entity_id=$3`,
            [batch.institutionId, item.entityTable, item.entityId],
          );
          const storedAt = existing.rows[0]?.updated_at
            ? existing.rows[0].updated_at.toISOString()
            : null;
          if (!shouldAcceptPush(storedAt, item.updatedAt)) {
            results.push({
              outboxId: item.outboxId,
              entityTable: item.entityTable,
              entityId: item.entityId,
              status: 'rejected_stale',
            });
            continue;
          }

          const isDeleted = item.op === 'delete';
          await pool.query(
            `INSERT INTO sync_records (
              institution_id, entity_table, entity_id, payload_enc, updated_at, device_id, is_deleted
            ) VALUES ($1,$2,$3,$4,$5::timestamptz,$6,$7)
            ON CONFLICT (institution_id, entity_table, entity_id) DO UPDATE SET
              payload_enc = EXCLUDED.payload_enc,
              updated_at = EXCLUDED.updated_at,
              device_id = EXCLUDED.device_id,
              is_deleted = EXCLUDED.is_deleted`,
            [
              batch.institutionId,
              item.entityTable,
              item.entityId,
              item.payloadEnc,
              item.updatedAt,
              item.deviceId ?? batch.deviceId ?? null,
              isDeleted,
            ],
          );
          results.push({
            outboxId: item.outboxId,
            entityTable: item.entityTable,
            entityId: item.entityId,
            status: 'accepted',
          });
        } catch (e) {
          results.push({
            outboxId: item.outboxId,
            entityTable: item.entityTable,
            entityId: item.entityId,
            status: 'error',
            message: e instanceof Error ? e.message : String(e),
          });
        }
      }

      const response: PushResponse = {
        results,
        serverTime: new Date().toISOString(),
      };
      res.json(response);
    } catch (e) {
      res.status(500).json({ error: e instanceof Error ? e.message : String(e) });
    }
  });

  router.get('/api/sync/pull', async (req: Request, res: Response) => {
    try {
      const since = String(req.query.since ?? '1970-01-01T00:00:00.000Z');
      const institutionId = String(
        req.query.institutionId ?? req.get('x-paie-institution') ?? '',
      ).trim();
      // Desktop pull currently only sends `since`; accept all institutions when allow-list empty,
      // otherwise require institutionId query (clients should pass it).
      let sql = `SELECT institution_id, entity_table, entity_id, payload_enc, updated_at, device_id, is_deleted
                 FROM sync_records WHERE updated_at > $1::timestamptz`;
      const params: unknown[] = [since];
      if (institutionId) {
        if (!institutionAllowed(env, institutionId)) {
          res.status(403).json({ error: 'institution-not-allowed' });
          return;
        }
        const ip = clientIp(req);
        const deviceId = String(req.query.deviceId ?? req.get('x-paie-device') ?? '').trim();
        if (deviceId) {
          await recordSighting(pool, institutionId, deviceId, ip).catch(() => {});
        }
        const access = await evaluateAccess(pool, {
          institutionId,
          deviceId,
          clientIp: ip,
        });
        if (access.blocked) {
          respondBlocked(res, access);
          return;
        }
        sql += ` AND institution_id=$2`;
        params.push(institutionId);
      } else if (env.allowedInstitutionIds.length === 1) {
        sql += ` AND institution_id=$2`;
        params.push(env.allowedInstitutionIds[0]);
      }
      sql += ` ORDER BY updated_at ASC LIMIT 500`;

      const q = await pool.query<{
        institution_id: string;
        entity_table: string;
        entity_id: string;
        payload_enc: string;
        updated_at: Date;
        device_id: string | null;
        is_deleted: boolean;
      }>(sql, params);

      const records: PullRecord[] = q.rows.map((r) => ({
        institutionId: r.institution_id,
        entityTable: r.entity_table,
        entityId: r.entity_id,
        op: r.is_deleted ? 'delete' : 'upsert',
        updatedAt: r.updated_at.toISOString(),
        deviceId: r.device_id ?? undefined,
        payloadEnc: r.payload_enc,
        isDeleted: r.is_deleted,
      }));

      const nextSince =
        records.length > 0
          ? records[records.length - 1]!.updatedAt
          : new Date().toISOString();

      const response: PullResponse = {
        records,
        serverTime: new Date().toISOString(),
        nextSince,
      };
      res.json(response);
    } catch (e) {
      res.status(500).json({ error: e instanceof Error ? e.message : String(e) });
    }
  });

  router.post('/api/sync/upload-media', async (req: Request, res: Response) => {
    try {
      const body = req.body as MediaUploadBody;
      if (!body?.institutionId || !body.fileId || !body.payloadEnc) {
        res.status(400).json({ error: 'bad-media' });
        return;
      }
      if (!institutionAllowed(env, body.institutionId)) {
        res.status(403).json({ error: 'institution-not-allowed' });
        return;
      }
      await pool.query(
        `INSERT INTO sync_media (
          institution_id, file_id, owner_entity, owner_id, mime, content_hash,
          payload_enc, updated_at, device_id
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::timestamptz,$9)
        ON CONFLICT (institution_id, file_id) DO UPDATE SET
          payload_enc = EXCLUDED.payload_enc,
          updated_at = EXCLUDED.updated_at,
          mime = EXCLUDED.mime,
          content_hash = EXCLUDED.content_hash,
          device_id = EXCLUDED.device_id`,
        [
          body.institutionId,
          body.fileId,
          body.ownerEntity,
          body.ownerId,
          body.mime ?? null,
          body.contentHash ?? null,
          body.payloadEnc,
          body.updatedAt || new Date().toISOString(),
          body.deviceId ?? null,
        ],
      );
      res.json({ ok: true, fileId: body.fileId });
    } catch (e) {
      res.status(500).json({ error: e instanceof Error ? e.message : String(e) });
    }
  });

  router.get('/api/sync/download-media/:fileId', async (req: Request, res: Response) => {
    try {
      const fileId = req.params.fileId;
      const institutionId = String(req.query.institutionId ?? '').trim();
      if (!institutionId) {
        res.status(400).json({ error: 'institutionId-required' });
        return;
      }
      const q = await pool.query(
        `SELECT * FROM sync_media WHERE institution_id=$1 AND file_id=$2 LIMIT 1`,
        [institutionId, fileId],
      );
      if (!q.rows[0]) {
        res.status(404).json({ error: 'not-found' });
        return;
      }
      const row = q.rows[0] as {
        payload_enc: string;
        mime: string | null;
        owner_entity: string;
        owner_id: string;
        content_hash: string | null;
        updated_at: Date;
      };
      res.json({
        fileId,
        institutionId,
        payloadEnc: row.payload_enc,
        mime: row.mime,
        ownerEntity: row.owner_entity,
        ownerId: row.owner_id,
        contentHash: row.content_hash,
        updatedAt: row.updated_at.toISOString(),
      });
    } catch (e) {
      res.status(500).json({ error: e instanceof Error ? e.message : String(e) });
    }
  });

  router.post('/api/admin/rehydrate', async (req: Request, res: Response) => {
    try {
      const body = req.body as RehydrateRequest;
      if (!body?.institutionId) {
        res.status(400).json({ error: 'institutionId-required' });
        return;
      }
      if (!institutionAllowed(env, body.institutionId)) {
        res.status(403).json({ error: 'institution-not-allowed' });
        return;
      }

      let sql = `SELECT institution_id, entity_table, entity_id, payload_enc, updated_at, device_id, is_deleted
                 FROM sync_records WHERE institution_id=$1`;
      const params: unknown[] = [body.institutionId];
      if (body.tables?.length) {
        sql += ` AND entity_table = ANY($2::text[])`;
        params.push(body.tables);
      }
      sql += ` ORDER BY updated_at ASC`;

      const q = await pool.query<{
        institution_id: string;
        entity_table: string;
        entity_id: string;
        payload_enc: string;
        updated_at: Date;
        device_id: string | null;
        is_deleted: boolean;
      }>(sql, params);

      const records: PullRecord[] = q.rows.map((r) => ({
        institutionId: r.institution_id,
        entityTable: r.entity_table,
        entityId: r.entity_id,
        op: r.is_deleted ? 'delete' : 'upsert',
        updatedAt: r.updated_at.toISOString(),
        deviceId: r.device_id ?? undefined,
        payloadEnc: r.payload_enc,
        isDeleted: r.is_deleted,
      }));

      const response: RehydrateResponse = {
        records,
        serverTime: new Date().toISOString(),
        count: records.length,
      };
      res.json(response);
    } catch (e) {
      res.status(500).json({ error: e instanceof Error ? e.message : String(e) });
    }
  });

  // --- Epic K: remote access control (HMAC; desktop gates mutate UI to admin/super) ---

  router.get('/api/access/check', async (req: Request, res: Response) => {
    try {
      const institutionId = String(req.query.institutionId ?? '').trim();
      const deviceId = String(req.query.deviceId ?? '').trim();
      if (!institutionId) {
        res.status(400).json({ error: 'institutionId-required' });
        return;
      }
      if (!institutionAllowed(env, institutionId)) {
        res.status(403).json({ error: 'institution-not-allowed' });
        return;
      }
      const ip = clientIp(req);
      if (deviceId) {
        await recordSighting(pool, institutionId, deviceId, ip).catch(() => {});
      }
      const access = await evaluateAccess(pool, {
        institutionId,
        deviceId,
        clientIp: ip,
      });
      res.json({
        ok: !access.blocked,
        blocked: access.blocked,
        institutionLocked: access.institutionLocked,
        reason: access.reason,
        lockUntil: access.lockUntil,
        matchedBlockId: access.matchedBlockId,
        clientIp: access.clientIp,
        serverTime: new Date().toISOString(),
      });
    } catch (e) {
      res.status(500).json({ error: e instanceof Error ? e.message : String(e) });
    }
  });

  router.get('/api/access/blocks', async (req: Request, res: Response) => {
    try {
      const institutionId = String(req.query.institutionId ?? '').trim();
      if (!institutionId) {
        res.status(400).json({ error: 'institutionId-required' });
        return;
      }
      if (!institutionAllowed(env, institutionId)) {
        res.status(403).json({ error: 'institution-not-allowed' });
        return;
      }
      const includeCleared = String(req.query.includeCleared ?? '') === '1';
      const q = await pool.query<{
        id: string;
        ip: string | null;
        device_id: string | null;
        reason: string | null;
        blocked_by: string | null;
        created_at: Date;
        cleared_at: Date | null;
        cleared_by: string | null;
      }>(
        includeCleared
          ? `SELECT id, ip, device_id, reason, blocked_by, created_at, cleared_at, cleared_by
             FROM access_blocks WHERE institution_id=$1
             ORDER BY created_at DESC LIMIT 200`
          : `SELECT id, ip, device_id, reason, blocked_by, created_at, cleared_at, cleared_by
             FROM access_blocks WHERE institution_id=$1 AND cleared_at IS NULL
             ORDER BY created_at DESC LIMIT 200`,
        [institutionId],
      );
      const lockQ = await pool.query<{
        lock_until: Date;
        reason: string | null;
        set_by: string | null;
        updated_at: Date;
      }>(
        `SELECT lock_until, reason, set_by, updated_at FROM institution_locks
         WHERE institution_id=$1 LIMIT 1`,
        [institutionId],
      );
      const lock = lockQ.rows[0];
      res.json({
        institutionId,
        blocks: q.rows.map((r) => ({
          id: r.id,
          ip: r.ip,
          deviceId: r.device_id,
          reason: r.reason,
          blockedBy: r.blocked_by,
          createdAt: r.created_at.toISOString(),
          clearedAt: r.cleared_at ? r.cleared_at.toISOString() : null,
          clearedBy: r.cleared_by,
          active: !r.cleared_at,
        })),
        institutionLock: lock
          ? {
              lockUntil: lock.lock_until.toISOString(),
              reason: lock.reason,
              setBy: lock.set_by,
              updatedAt: lock.updated_at.toISOString(),
              active: lock.lock_until.getTime() > Date.now(),
            }
          : null,
        serverTime: new Date().toISOString(),
      });
    } catch (e) {
      res.status(500).json({ error: e instanceof Error ? e.message : String(e) });
    }
  });

  router.post('/api/access/blocks', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        institutionId?: string;
        ip?: string | null;
        deviceId?: string | null;
        reason?: string | null;
        actorUsername?: string | null;
      };
      const institutionId = String(body.institutionId ?? '').trim();
      const ip = normalizeIp(body.ip) || null;
      const deviceId = String(body.deviceId ?? '').trim() || null;
      const reason = String(body.reason ?? '').trim() || null;
      const actor = String(body.actorUsername ?? '').trim() || null;
      if (!institutionId) {
        res.status(400).json({ error: 'institutionId-required' });
        return;
      }
      if (!institutionAllowed(env, institutionId)) {
        res.status(403).json({ error: 'institution-not-allowed' });
        return;
      }
      if (!ip && !deviceId) {
        res.status(400).json({ error: 'ip-or-deviceId-required' });
        return;
      }
      const id = randomUUID();
      await pool.query(
        `INSERT INTO access_blocks (
          id, institution_id, ip, device_id, reason, blocked_by, created_at
        ) VALUES ($1,$2,$3,$4,$5,$6,NOW())`,
        [id, institutionId, ip, deviceId, reason, actor],
      );
      res.json({
        ok: true,
        block: {
          id,
          institutionId,
          ip,
          deviceId,
          reason,
          blockedBy: actor,
          createdAt: new Date().toISOString(),
          active: true,
        },
      });
    } catch (e) {
      res.status(500).json({ error: e instanceof Error ? e.message : String(e) });
    }
  });

  router.post('/api/access/blocks/:id/clear', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const body = (req.body ?? {}) as {
        institutionId?: string;
        actorUsername?: string | null;
      };
      const institutionId = String(body.institutionId ?? '').trim();
      const actor = String(body.actorUsername ?? '').trim() || null;
      if (!id || !institutionId) {
        res.status(400).json({ error: 'id-and-institutionId-required' });
        return;
      }
      if (!institutionAllowed(env, institutionId)) {
        res.status(403).json({ error: 'institution-not-allowed' });
        return;
      }
      const q = await pool.query(
        `UPDATE access_blocks
         SET cleared_at = NOW(), cleared_by = $3
         WHERE id=$1 AND institution_id=$2 AND cleared_at IS NULL
         RETURNING id`,
        [id, institutionId, actor],
      );
      if (!q.rows[0]) {
        res.status(404).json({ error: 'not-found-or-already-cleared' });
        return;
      }
      res.json({ ok: true, id, cleared: true });
    } catch (e) {
      res.status(500).json({ error: e instanceof Error ? e.message : String(e) });
    }
  });

  /** K1 — institution lock until date (set / clear). */
  router.post('/api/access/lock', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        institutionId?: string;
        lockUntil?: string;
        reason?: string | null;
        actorUsername?: string | null;
      };
      const institutionId = String(body.institutionId ?? '').trim();
      const lockUntil = String(body.lockUntil ?? '').trim();
      const reason = String(body.reason ?? '').trim() || null;
      const actor = String(body.actorUsername ?? '').trim() || null;
      if (!institutionId || !lockUntil) {
        res.status(400).json({ error: 'institutionId-and-lockUntil-required' });
        return;
      }
      if (!institutionAllowed(env, institutionId)) {
        res.status(403).json({ error: 'institution-not-allowed' });
        return;
      }
      const until = new Date(lockUntil);
      if (Number.isNaN(until.getTime())) {
        res.status(400).json({ error: 'bad-lockUntil' });
        return;
      }
      await pool.query(
        `INSERT INTO institution_locks (institution_id, lock_until, reason, set_by, updated_at)
         VALUES ($1, $2::timestamptz, $3, $4, NOW())
         ON CONFLICT (institution_id) DO UPDATE SET
           lock_until = EXCLUDED.lock_until,
           reason = EXCLUDED.reason,
           set_by = EXCLUDED.set_by,
           updated_at = NOW()`,
        [institutionId, until.toISOString(), reason, actor],
      );
      res.json({
        ok: true,
        institutionLock: {
          institutionId,
          lockUntil: until.toISOString(),
          reason,
          setBy: actor,
          active: until.getTime() > Date.now(),
        },
      });
    } catch (e) {
      res.status(500).json({ error: e instanceof Error ? e.message : String(e) });
    }
  });

  router.post('/api/access/lock/clear', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        institutionId?: string;
        actorUsername?: string | null;
      };
      const institutionId = String(body.institutionId ?? '').trim();
      if (!institutionId) {
        res.status(400).json({ error: 'institutionId-required' });
        return;
      }
      if (!institutionAllowed(env, institutionId)) {
        res.status(403).json({ error: 'institution-not-allowed' });
        return;
      }
      await pool.query(`DELETE FROM institution_locks WHERE institution_id=$1`, [
        institutionId,
      ]);
      res.json({ ok: true, cleared: true, institutionId });
    } catch (e) {
      res.status(500).json({ error: e instanceof Error ? e.message : String(e) });
    }
  });

  return router;
}
