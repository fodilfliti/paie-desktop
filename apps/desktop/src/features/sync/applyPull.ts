/**
 * Apply pull/rehydrate envelopes to local SQLite (decrypt → LWW upsert).
 * Never wipes the whole DB.
 */
import {
  decryptSyncPayload,
  isSyncTable,
  shouldAcceptRemote,
  type PullRecord,
  type SyncTable,
} from '@paie/shared';
import { resolveE2eeAesKey } from '../../secrets/keyring';
import { queryAll, runSql } from '../../db/client';

function quoteIdent(name: string): string {
  if (!/^[a-z_][a-z0-9_]*$/i.test(name)) {
    throw new Error(`Invalid column: ${name}`);
  }
  return name;
}

async function localUpdatedAt(table: SyncTable, entityId: string): Promise<string | null> {
  const rows = await queryAll<{ updated_at: string | null }>(
    `SELECT updated_at FROM ${table} WHERE id=? LIMIT 1`,
    [entityId],
  );
  return rows[0]?.updated_at ?? null;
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
      const local = await localUpdatedAt(table, String(row.id ?? ''));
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

      const localAt = await localUpdatedAt(table, rec.entityId);
      if (!shouldAcceptRemote(localAt, rec.updatedAt)) {
        skipped += 1;
        continue;
      }

      if (rec.op === 'delete' || rec.isDeleted) {
        const row = await decryptSyncPayload(rec.payloadEnc, key);
        if (await shouldSkipClosedPayroll(table, row)) {
          skipped += 1;
          continue;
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
          await upsertRow(table, { ...row, is_deleted: 1, is_synced: 1 });
        }
        applied += 1;
        continue;
      }

      const row = await decryptSyncPayload(rec.payloadEnc, key);
      if (await shouldSkipClosedPayroll(table, row)) {
        skipped += 1;
        continue;
      }
      await upsertRow(table, { ...row, is_synced: 1 });
      applied += 1;
    } catch (e) {
      console.warn('[OjorDesk] apply pull record failed', rec.entityTable, rec.entityId, e);
      errors += 1;
    }
  }

  return { applied, skipped, errors };
}
