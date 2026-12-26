/**
 * Pending pay-data changes: RH edits live data, payroll uses the confirmed snapshot
 * (`employee_payroll_snapshot`) until the comptable/admin confirms. See payData.ts.
 */
import {
  diffPayFields,
  livePayDataSelectSql,
  PAY_FIELD_DEFS,
  payFieldDef,
  readPayFields,
  snapshotFromLiveSql,
  type PayFieldDef,
  type PayFieldDiff,
  type PayFieldKey,
  type PayFieldValue,
} from '@paie/shared';
import { toPlainFieldValue } from '../../crypto/fieldCrypto';
import { queryAll, runSql } from '../../db/client';
import { scheduleAfterMutation } from '../sync';
import { recalcWorkerSlipsInOpenMonths } from './payrollCalc';

export interface PendingPayDiff extends PayFieldDiff {
  /** Resolved display text for grade / payment / secret fields (null → format raw value). */
  beforeText: string | null;
  afterText: string | null;
}

export interface PendingPayChange {
  /** = employeeId (DataGrid row key). */
  id: string;
  employeeId: string;
  matricule: string;
  nameAr: string;
  nameFr: string;
  diffs: PendingPayDiff[];
}

type PlainRow = Record<string, unknown>;

interface RawPending {
  employeeId: string;
  matricule: string;
  nameAr: string;
  nameFr: string;
  diffs: PayFieldDiff[];
}

function normalizeAccount(v: string | null | undefined): string {
  return (v ?? '').replace(/\s+/g, '');
}

async function loadRawPending(onlyIds?: readonly string[]): Promise<RawPending[]> {
  const [live, snaps, names] = await Promise.all([
    queryAll<PlainRow>(
      `${livePayDataSelectSql()}
       WHERE e.is_deleted=0 AND IFNULL(e.status_code,'1')='1'`,
    ),
    queryAll<PlainRow>(`SELECT * FROM employee_payroll_snapshot WHERE is_deleted=0`),
    queryAll<PlainRow>(
      `SELECT id, matricule, last_name_ar, first_name_ar, last_name_fr, first_name_fr
       FROM employees WHERE is_deleted=0`,
    ),
  ]);
  const snapBy = new Map(snaps.map((s) => [String(s.employee_id), s]));
  const nameBy = new Map(names.map((n) => [String(n.id), n]));
  const only = onlyIds ? new Set(onlyIds) : null;
  const out: RawPending[] = [];
  for (const l of live) {
    const id = String(l.employee_id);
    if (only && !only.has(id)) continue;
    const snap = snapBy.get(id);
    if (!snap) continue; // no snapshot yet → payroll uses live data, nothing pending
    let diffs = diffPayFields(snap, l);
    if (diffs.some((d) => d.key === 'bank_account_enc')) {
      // Ciphertext differs on every encryption — compare the decrypted account number instead.
      const [before, after] = await Promise.all([
        toPlainFieldValue(snap.bank_account_enc as string | null),
        toPlainFieldValue(l.bank_account_enc as string | null),
      ]);
      if (normalizeAccount(before) === normalizeAccount(after)) {
        diffs = diffs.filter((d) => d.key !== 'bank_account_enc');
      }
    }
    if (diffs.length === 0) continue;
    const n = nameBy.get(id);
    out.push({
      employeeId: id,
      matricule: String(n?.matricule ?? ''),
      nameAr: `${n?.last_name_ar ?? ''} ${n?.first_name_ar ?? ''}`.trim(),
      nameFr: `${n?.last_name_fr ?? ''} ${n?.first_name_fr ?? ''}`.trim(),
      diffs,
    });
  }
  out.sort((a, b) => a.matricule.localeCompare(b.matricule));
  return out;
}

export async function countPendingPayChanges(): Promise<number> {
  try {
    return (await loadRawPending()).length;
  } catch {
    return 0;
  }
}

/** Pending workers for one employee (RH worker-file badge). */
export async function loadPendingForEmployee(employeeId: string): Promise<PendingPayChange | null> {
  const list = await loadPendingPayChanges('ar', [employeeId]);
  return list[0] ?? null;
}

export async function loadPendingPayChanges(
  locale: 'ar' | 'fr',
  onlyIds?: readonly string[],
): Promise<PendingPayChange[]> {
  const raw = await loadRawPending(onlyIds);
  if (raw.length === 0) return [];
  const [grades, payments] = await Promise.all([
    queryAll<PlainRow>(`SELECT id, name_ar, name_fr FROM ref_grade WHERE is_deleted=0`),
    queryAll<PlainRow>(`SELECT id, name_ar, name_fr FROM ref_payment_method WHERE is_deleted=0`),
  ]);
  const pick = (r: PlainRow) => String((locale === 'fr' ? r.name_fr || r.name_ar : r.name_ar) ?? '');
  const gradeName = new Map(grades.map((g) => [String(g.id), pick(g)]));
  const payName = new Map(payments.map((p) => [String(p.id), pick(p)]));

  async function text(kind: PayFieldDiff['kind'], v: PayFieldValue): Promise<string | null> {
    if (v === null || v === '') return null;
    if (kind === 'grade') return gradeName.get(String(v)) ?? String(v);
    if (kind === 'payment') return payName.get(String(v)) ?? String(v);
    if (kind === 'secret') return (await toPlainFieldValue(String(v))) ?? '';
    return null;
  }

  const out: PendingPayChange[] = [];
  for (const r of raw) {
    const diffs: PendingPayDiff[] = [];
    for (const d of r.diffs) {
      diffs.push({
        ...d,
        beforeText: await text(d.kind, d.before),
        afterText: await text(d.kind, d.after),
      });
    }
    out.push({ ...r, id: r.employeeId, diffs });
  }
  return out;
}

function changedOnly(
  diffs: readonly PayFieldDiff[],
  side: 'before' | 'after',
): Partial<Record<PayFieldKey, PayFieldValue>> {
  const o: Partial<Record<PayFieldKey, PayFieldValue>> = {};
  for (const d of diffs) o[d.key] = d[side];
  return o;
}

/**
 * Confirm: snapshot ← live for the given workers (re-read at confirm time) + audit log.
 * Returns how many workers were actually confirmed.
 */
export async function confirmPayChanges(
  employeeIds: readonly string[],
  confirmedBy: string,
): Promise<number> {
  if (employeeIds.length === 0) return 0;
  const fresh = await loadRawPending(employeeIds);
  const confirmedIds: string[] = [];
  let n = 0;
  for (const p of fresh) {
    const now = new Date().toISOString();
    await runSql(snapshotFromLiveSql('e.id=?', 'overwrite'), [
      confirmedBy,
      now,
      now,
      now,
      p.employeeId,
    ]);
    const logId = crypto.randomUUID();
    await runSql(
      `INSERT INTO payroll_change_log (
         id, employee_id, before_json, after_json, confirmed_by, confirmed_at,
         created_at, updated_at, is_deleted, is_synced
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`,
      [
        logId,
        p.employeeId,
        JSON.stringify(changedOnly(p.diffs, 'before')),
        JSON.stringify(changedOnly(p.diffs, 'after')),
        confirmedBy,
        now,
        now,
        now,
      ],
    );
    scheduleAfterMutation('employee_payroll_snapshot', p.employeeId);
    scheduleAfterMutation('payroll_change_log', logId);
    confirmedIds.push(p.employeeId);
    n += 1;
  }
  if (confirmedIds.length > 0) {
    await recalcWorkerSlipsInOpenMonths(confirmedIds);
  }
  return n;
}

/**
 * Refuse pending RH edits: copy the confirmed snapshot values back onto live
 * `employees` / `employee_career`. Payroll already uses the snapshot, so slips
 * do not change. Logs the refusal in `payroll_change_log`.
 * Returns how many workers were reverted.
 */
export async function refusePayChanges(
  employeeIds: readonly string[],
  refusedBy: string,
): Promise<number> {
  if (employeeIds.length === 0) return 0;
  const fresh = await loadRawPending(employeeIds);
  let n = 0;
  for (const p of fresh) {
    const snaps = await queryAll<PlainRow>(
      `SELECT * FROM employee_payroll_snapshot WHERE employee_id=? AND is_deleted=0 LIMIT 1`,
      [p.employeeId],
    );
    const snap = snaps[0];
    if (!snap) continue;

    const careerKeys = (PAY_FIELD_DEFS as readonly PayFieldDef[])
      .filter((d) => d.source === 'career')
      .map((d) => d.key);
    const empKeys = (PAY_FIELD_DEFS as readonly PayFieldDef[])
      .filter((d) => d.source === 'employee')
      .map((d) => d.key);
    const needsCareer = p.diffs.some((d) => careerKeys.includes(d.key));
    const careerId = (
      await queryAll<{ id: string }>(
        `SELECT id FROM employee_career
         WHERE employee_id=? AND is_deleted=0 AND effective_to IS NULL
         ORDER BY updated_at DESC LIMIT 1`,
        [p.employeeId],
      )
    )[0]?.id;
    if (needsCareer && !careerId) {
      throw new Error(`refuse: no open career row for ${p.matricule}`);
    }

    const now = new Date().toISOString();
    const empSql = empKeys.map((k) => `${k}=?`).join(', ');
    await runSql(
      `UPDATE employees SET ${empSql}, updated_at=?, is_synced=0 WHERE id=?`,
      [...empKeys.map((k) => snap[k] ?? null), now, p.employeeId],
    );
    if (careerId) {
      const careerSql = careerKeys.map((k) => `${k}=?`).join(', ');
      await runSql(
        `UPDATE employee_career SET ${careerSql}, updated_at=?, is_synced=0 WHERE id=?`,
        [...careerKeys.map((k) => snap[k] ?? null), now, careerId],
      );
      scheduleAfterMutation('employee_career', careerId);
    }
    scheduleAfterMutation('employees', p.employeeId);

    const logId = crypto.randomUUID();
    await runSql(
      `INSERT INTO payroll_change_log (
         id, employee_id, before_json, after_json, confirmed_by, confirmed_at,
         created_at, updated_at, is_deleted, is_synced
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`,
      [
        logId,
        p.employeeId,
        JSON.stringify(changedOnly(p.diffs, 'after')),
        JSON.stringify(changedOnly(p.diffs, 'before')),
        `refuse:${refusedBy}`,
        now,
        now,
        now,
      ],
    );
    scheduleAfterMutation('payroll_change_log', logId);
    n += 1;
  }
  return n;
}

/** Re-snapshot every active worker from live data (after a bulk import). */
export async function rebuildAllPayrollSnapshots(confirmedBy: string): Promise<void> {
  const now = new Date().toISOString();
  await runSql(snapshotFromLiveSql('1=1', 'overwrite'), [confirmedBy, now, now, now]);
}

/** Human label for a raw (non-resolved) value. */
export function formatPlainPayValue(
  key: PayFieldKey,
  v: PayFieldValue,
  t: (k: string) => string,
): string {
  if (v === null || v === undefined || v === '') {
    return payFieldDef(key).kind === 'bool' ? t('payPending.no') : t('payPending.empty');
  }
  if (payFieldDef(key).kind === 'bool') {
    return Number(v) ? t('payPending.yes') : t('payPending.no');
  }
  return String(v);
}

export { readPayFields };
