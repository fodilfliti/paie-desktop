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

function institutionAllowed(env: ServerEnv, id: string): boolean {
  if (env.allowedInstitutionIds.length === 0) return true;
  return env.allowedInstitutionIds.includes(id);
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

  /** Devices that appeared in sync_records (not live presence). */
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
      }>(
        `SELECT device_id,
                MAX(updated_at) AS last_seen,
                COUNT(*)::text AS pushes
         FROM sync_records
         WHERE institution_id=$1 AND device_id IS NOT NULL AND TRIM(device_id) <> ''
         GROUP BY device_id
         ORDER BY last_seen DESC`,
        [institutionId],
      );
      res.json({
        institutionId,
        devices: q.rows.map((r) => ({
          deviceId: r.device_id,
          lastSeen: r.last_seen.toISOString(),
          pushes: Number(r.pushes ?? 0),
        })),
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

  return router;
}
