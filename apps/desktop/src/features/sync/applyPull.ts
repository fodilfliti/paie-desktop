/**
 * Apply pull/rehydrate envelopes to local SQLite (decrypt → LWW upsert).
 * Never wipes the whole DB.
 * Logs admin-visible conflict events (dirty local overwritten / closed-payroll skip).
 * Skips local-only app logins (hidden super / ojor_super) from cloud.
 */
import {
  decryptSyncPayload,
  isLocalOnlyUsername,
  isSyncTable,
  shouldAcceptRemote,
  type PullRecord,
  type SyncTable,
} from '@paie/shared';
import { desktopBootstrap } from '../../config/env';
import { resolveE2eeAesKey } from '../../secrets/keyring';
import { queryAll, runSql } from '../../db/client';
import { normalizeRowEncFields } from '../../crypto/migrateFieldCrypto';
import { logSyncConflict } from './conflictLog';

async function normalizePulledRow(
  table: string,
  row: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  try {
    return await normalizeRowEncFields(table, { ...row });
  } catch (e) {
    console.warn('[OjorDesk] normalize enc fields on pull failed', table, e);
    return row;
  }
}

function quoteIdent(name: string): string {
  if (!/^[a-z_][a-z0-9_]*$/i.test(name)) {
    throw new Error(`Invalid column: ${name}`);
  }
  return name;
}

function localOnlyNames(): string[] {
  const hidden = desktopBootstrap.hiddenAdminUsername.trim();
  return hidden ? [hidden] : ['ojor_super'];
}

interface LocalRowMeta {
  updated_at: string | null;
  is_synced: number | null;
}

async function localRowMeta(table: SyncTable, entityId: string): Promise<LocalRowMeta | null> {
  const rows = await queryAll<LocalRowMeta>(
    `SELECT updated_at, is_synced FROM ${table} WHERE id=? LIMIT 1`,
    [entityId],
  );
  return rows[0] ?? null;
}

/** Never apply cloud envelopes for the per-PC hidden super login. */
async function shouldSkipLocalOnlyLogin(
  table: SyncTable,
  row: Record<string, unknown>,
): Promise<boolean> {
  const names = localOnlyNames();
  if (table === 'users') {
    return isLocalOnlyUsername(String(row.username ?? ''), names);
  }
  if (table === 'user_roles') {
    const userId = String(row.user_id ?? '');
    if (!userId) return false;
    const users = await queryAll<{ username: string }>(
      `SELECT username FROM users WHERE id=? LIMIT 1`,
      [userId],
    );
    if (users[0] && isLocalOnlyUsername(users[0].username, names)) return true;
    return false;
  }
  return false;
}

async function isClosedPayrollRun(runId: string): Promise<boolean> {
  const rows = await queryAll<{ status: string | null }>(
    `SELECT status FROM payroll_runs WHERE id=? LIMIT 1`,
    [runId],
  );
  const s = (rows[0]?.status ?? '').toLowerCase();
  return s === 'closed' || s === 'locked' || s === 'final';
}

/**
 * Skip applying older remote mutations onto a locally closed payroll month tree.
 */
async function shouldSkipClosedPayroll(table: SyncTable, row: Record<string, unknown>): Promise<boolean> {
  if (table === 'payroll_runs') {
    const id = String(row.id ?? '');
    if (!id) return false;
    return isClosedPayrollRun(id);
  }
  if (table === 'payslips' || table === 'payslip_lines' || table === 'payroll_aggregates') {
    const runId = String(row.payroll_run_id ?? row.run_id ?? '');
    if (runId && (await isClosedPayrollRun(runId))) {
      const local = await localRowMeta(table, String(row.id ?? ''));
      // Only skip if we already have a local row under a closed run
      return local != null;
    }
  }
  return false;
}

async function upsertRow(table: SyncTable, row: Record<string, unknown>): Promise<void> {
  const id = String(row.id ?? '');
  if (!id) throw new Error('Row missing id');

  const cols = Object.keys(row).filter((k) => /^[a-z_][a-z0-9_]*$/i.test(k));
  if (!cols.includes('id')) cols.unshift('id');

  const placeholders = cols.map(() => '?').join(', ');
  const colSql = cols.map(quoteIdent).join(', ');
  const updates = cols
    .filter((c) => c !== 'id')
    .map((c) => `${quoteIdent(c)}=excluded.${quoteIdent(c)}`)
    .join(', ');
  const values = cols.map((c) => row[c] ?? null);

  await runSql(
    `INSERT INTO ${table} (${colSql}) VALUES (${placeholders})
     ON CONFLICT(id) DO UPDATE SET ${updates}`,
    values,
  );
}

export interface ApplyPullResult {
  applied: number;
  skipped: number;
  errors: number;
}

export async function applyPullRecords(records: PullRecord[]): Promise<ApplyPullResult> {
  const key = await resolveE2eeAesKey();
  if (!key) {
    throw new Error('E2EE key required to decrypt sync envelopes');
  }

  let applied = 0;
  let skipped = 0;
  let errors = 0;

  for (const rec of records) {
    try {
      if (!isSyncTable(rec.entityTable)) {
        skipped += 1;
        continue;
      }
      const table = rec.entityTable;

      const local = await localRowMeta(table, rec.entityId);
      const localAt = local?.updated_at ?? null;
      if (!shouldAcceptRemote(localAt, rec.updatedAt)) {
        skipped += 1;
        continue;
      }

      if (rec.op === 'delete' || rec.isDeleted) {
        const row = await decryptSyncPayload(rec.payloadEnc, key);
        if (await shouldSkipLocalOnlyLogin(table, row)) {
          skipped += 1;
          continue;
        }
        if (await shouldSkipClosedPayroll(table, row)) {
          await logSyncConflict({
            entityTable: table,
            entityId: rec.entityId,
            reason: 'closed_payroll_skip',
            localUpdatedAt: localAt,
            remoteUpdatedAt: rec.updatedAt,
            op: 'delete',
          });
          skipped += 1;
          continue;
        }
        if (local && Number(local.is_synced) === 0) {
          await logSyncConflict({
            entityTable: table,
            entityId: rec.entityId,
            reason: 'remote_won_dirty_local',
            localUpdatedAt: localAt,
            remoteUpdatedAt: rec.updatedAt,
            op: 'delete',
          });
        }
        const now = new Date().toISOString();
        await runSql(
          `UPDATE ${table} SET is_deleted=1, updated_at=?, is_synced=1 WHERE id=?`,
          [rec.updatedAt || now, rec.entityId],
        );
        // If row never existed, insert tombstone when payload has fields
        const exists = await queryAll<{ id: string }>(
          `SELECT id FROM ${table} WHERE id=? LIMIT 1`,
          [rec.entityId],
        );
        if (!exists[0] && row.id) {
          await upsertRow(table, {
            ...(await normalizePulledRow(table, row)),
            is_deleted: 1,
            is_synced: 1,
          });
        }
        applied += 1;
        continue;
      }

      const row = await decryptSyncPayload(rec.payloadEnc, key);
      if (await shouldSkipLocalOnlyLogin(table, row)) {
        skipped += 1;
        continue;
      }
      if (await shouldSkipClosedPayroll(table, row)) {
        await logSyncConflict({
          entityTable: table,
          entityId: rec.entityId,
          reason: 'closed_payroll_skip',
          localUpdatedAt: localAt,
          remoteUpdatedAt: rec.updatedAt,
          op: rec.op || 'upsert',
        });
        skipped += 1;
        continue;
      }
      if (local && Number(local.is_synced) === 0) {
        await logSyncConflict({
          entityTable: table,
          entityId: rec.entityId,
          reason: 'remote_won_dirty_local',
          localUpdatedAt: localAt,
          remoteUpdatedAt: rec.updatedAt,
          op: rec.op || 'upsert',
        });
      }
      await upsertRow(table, {
        ...(await normalizePulledRow(table, row)),
        is_synced: 1,
      });
      applied += 1;
    } catch (e) {
      console.warn('[OjorDesk] apply pull record failed', rec.entityTable, rec.entityId, e);
      errors += 1;
    }
  }

  return { applied, skipped, errors };
}
