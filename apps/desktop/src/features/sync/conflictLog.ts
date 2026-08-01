/**
 * Persist sync conflict / skip events for admin review (local-only).
 */
import { queryAll, runSql } from '../../db/client';

export type SyncConflictReason = 'remote_won_dirty_local' | 'closed_payroll_skip';

export interface SyncConflictEvent {
  id: string;
  entity_table: string;
  entity_id: string;
  reason: SyncConflictReason | string;
  local_updated_at: string | null;
  remote_updated_at: string | null;
  op: string | null;
  reviewed: number;
  created_at: string;
}

export interface LogSyncConflictInput {
  entityTable: string;
  entityId: string;
  reason: SyncConflictReason;
  localUpdatedAt: string | null;
  remoteUpdatedAt: string | null;
  op?: string | null;
}

/** Insert one event; never throws to callers (pull must not block). */
export async function logSyncConflict(input: LogSyncConflictInput): Promise<void> {
  try {
    const now = new Date().toISOString();
    await runSql(
      `INSERT INTO sync_conflict_log (
         id, entity_table, entity_id, reason,
         local_updated_at, remote_updated_at, op,
         reviewed, created_at, updated_at, is_deleted, is_synced
       ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 0, 1)`,
      [
        crypto.randomUUID(),
        input.entityTable,
        input.entityId,
        input.reason,
        input.localUpdatedAt,
        input.remoteUpdatedAt,
        input.op ?? null,
        now,
        now,
      ],
    );
  } catch (e) {
    console.warn('[OjorDesk] sync conflict log failed', e);
  }
}

export async function countUnreviewedConflicts(): Promise<number> {
  const rows = await queryAll<{ n: number }>(
    `SELECT COUNT(*) AS n FROM sync_conflict_log
     WHERE reviewed=0 AND is_deleted=0`,
  );
  return Number(rows[0]?.n ?? 0);
}

export interface ListConflictsFilter {
  entityTable?: string;
  /** ISO date prefix / lower bound on created_at (inclusive) */
  since?: string;
  reviewed?: 'all' | 'open' | 'done';
  limit?: number;
}

export async function listSyncConflicts(
  filter: ListConflictsFilter = {},
): Promise<SyncConflictEvent[]> {
  const where: string[] = ['is_deleted=0'];
  const params: unknown[] = [];

  if (filter.entityTable) {
    where.push('entity_table=?');
    params.push(filter.entityTable);
  }
  if (filter.since) {
    where.push('created_at>=?');
    params.push(filter.since);
  }
  if (filter.reviewed === 'open') {
    where.push('reviewed=0');
  } else if (filter.reviewed === 'done') {
    where.push('reviewed=1');
  }

  const limit = Math.min(Math.max(filter.limit ?? 200, 1), 500);
  params.push(limit);

  return queryAll<SyncConflictEvent>(
    `SELECT id, entity_table, entity_id, reason,
            local_updated_at, remote_updated_at, op, reviewed, created_at
     FROM sync_conflict_log
     WHERE ${where.join(' AND ')}
     ORDER BY created_at DESC
     LIMIT ?`,
    params,
  );
}

export async function markConflictReviewed(id: string): Promise<void> {
  const now = new Date().toISOString();
  await runSql(
    `UPDATE sync_conflict_log SET reviewed=1, updated_at=? WHERE id=? AND is_deleted=0`,
    [now, id],
  );
}

export async function markAllConflictsReviewed(): Promise<number> {
  const now = new Date().toISOString();
  const before = await countUnreviewedConflicts();
  await runSql(
    `UPDATE sync_conflict_log SET reviewed=1, updated_at=? WHERE reviewed=0 AND is_deleted=0`,
    [now],
  );
  return before;
}
