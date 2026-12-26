/**
 * Replace Paradox roster buckets (المرسمين / متعاقدين) with SQL personnel service_emp.
 *
 *   npx tsx scripts/heal-service-from-sql.ts
 *   npx tsx scripts/heal-service-from-sql.ts --dry-run
 *
 * Close OjorDesk first so ojordesk.db is unlocked.
 */
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  employeeIdsOnParadoxRosterService,
  isParadoxRosterServiceLabel,
  planSqlPersonnelServiceOverlay,
  stripServiceTatweel,
} from '../packages/shared/src/legacy/sqlPersonnelService.ts';
import { fetchSqlPersonnelServices } from './legacy-import/fetchSqlPersonnelServices.ts';

const dbPath = path.join(process.env.APPDATA!, 'dz.wilaya.ojordesk', 'ojordesk.db');
const dry = process.argv.includes('--dry-run');

function main() {
  const sqlRows = fetchSqlPersonnelServices();
  if (sqlRows.length === 0) {
    throw new Error('SQL personnel returned no rows. Check localhost / personnel.');
  }
  if (!dry) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    fs.copyFileSync(dbPath, `${dbPath}.bak-service-sql-${stamp}`);
    console.log('Backup ok');
  }

  const db = new DatabaseSync(dbPath);
  const employees = db
    .prepare(
      `SELECT e.id, e.matricule, e.status_code, e.last_name_ar, e.first_name_ar, e.last_name_fr, e.first_name_fr,
              e.cnas_number, s.name_ar AS service_label
       FROM employees e
       LEFT JOIN ref_service s ON s.id = e.service_id AND s.is_deleted = 0
       WHERE e.is_deleted = 0`,
    )
    .all() as {
    id: string;
    matricule: string | null;
    status_code: string | null;
    last_name_ar: string | null;
    first_name_ar: string | null;
    last_name_fr: string | null;
    first_name_fr: string | null;
    cnas_number: string | null;
    service_label: string | null;
  }[];

  const plan = planSqlPersonnelServiceOverlay(employees, sqlRows);
  const overlayed = new Set(plan.map((p) => p.employeeId));
  const clearIds = employeeIdsOnParadoxRosterService(employees, overlayed);
  const serviceIdByLabel = new Map<string, string>();
  for (const row of db
    .prepare(`SELECT id, name_ar, name_fr FROM ref_service WHERE is_deleted = 0`)
    .all() as { id: string; name_ar: string | null; name_fr: string | null }[]) {
    if (row.name_ar) serviceIdByLabel.set(stripServiceTatweel(row.name_ar), row.id);
    if (row.name_fr) serviceIdByLabel.set(stripServiceTatweel(row.name_fr), row.id);
  }

  const now = new Date().toISOString();
  let updated = 0;
  let missingRef = 0;
  const update = db.prepare(
    `UPDATE employees SET service_id = ?, updated_at = ?, is_synced = 0 WHERE id = ?`,
  );
  const clear = db.prepare(
    `UPDATE employees SET service_id = NULL, updated_at = ?, is_synced = 0 WHERE id = ?`,
  );
  for (const item of plan) {
    const serviceId = serviceIdByLabel.get(item.serviceLabel);
    if (!serviceId) {
      missingRef += 1;
      console.warn('No ref_service for', item.serviceLabel);
      continue;
    }
    if (!dry) update.run(serviceId, now, item.employeeId);
    updated += 1;
  }
  if (!dry) {
    for (const id of clearIds) clear.run(now, id);
  }

  const byId = new Map(employees.map((e) => [e.id, e]));
  const unmatchedActive = [...clearIds, ...employees.filter((e) => !e.service_label).map((e) => e.id)]
    .map((id) => byId.get(id))
    .filter((e): e is (typeof employees)[number] => Boolean(e) && (e.status_code ?? '1') === '1')
    .map((e) => e.matricule)
    .filter((m, i, arr): m is string => Boolean(m) && arr.indexOf(m) === i)
    .sort();

  const leftover = dry
    ? []
    : (
        db
          .prepare(
            `SELECT s.name_ar AS label, COUNT(*) AS n
             FROM employees e
             LEFT JOIN ref_service s ON s.id = e.service_id
             WHERE e.is_deleted = 0 AND IFNULL(e.status_code,'1') = '1'
             GROUP BY s.name_ar`,
          )
          .all() as { label: string | null; n: number }[]
      ).filter((r) => !r.label || isParadoxRosterServiceLabel(r.label));

  console.log({
    dry,
    sqlRows: sqlRows.length,
    planned: plan.length,
    updated,
    missingRef,
    clearedRoster: clearIds.length,
    unmatchedActive,
    activeStillBucketOrEmpty: leftover,
  });
}

main();
