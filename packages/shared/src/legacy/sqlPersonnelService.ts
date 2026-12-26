/**
 * Paradox `tb_service` stores payroll roster buckets (المرسمين / متعاقدين),
 * not the office service. Real المصلحة lives on SQL personnel `service_emp`
 * (مصلحة الإستغلال، الصيانة، الإدارة و الإمداد، الإعلام الآلي).
 */

export interface SqlPersonnelServiceRow {
  nom_emp?: string | null;
  prenom_emp?: string | null;
  nom_fr?: string | null;
  prenom_fr?: string | null;
  cnas_emp?: string | null;
  service_emp?: string | null;
}

export interface LiveEmployeeServiceRow {
  id: string;
  last_name_ar?: string | null;
  first_name_ar?: string | null;
  last_name_fr?: string | null;
  first_name_fr?: string | null;
  cnas_number?: string | null;
  service_label?: string | null;
}

export interface SqlPersonnelServicePlan {
  employeeId: string;
  serviceLabel: string;
}

export function digitsOnly(value: string | null | undefined): string {
  return String(value ?? '').replace(/\D/g, '');
}

export function normalizePersonKey(value: string | null | undefined): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[\u0640]/g, '')
    .replace(/[\s\-_'’]+/g, ' ')
    .trim();
}

export function stripServiceTatweel(value: string | null | undefined): string {
  return String(value ?? '')
    .replace(/\u0640/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Paradox CD_SERVICE labels that are roster buckets, not an office service. */
export function isParadoxRosterServiceLabel(value: string | null | undefined): boolean {
  const s = stripServiceTatweel(value);
  if (!s) return false;
  if (/^service\s+\d+$/i.test(s)) return true;
  return /مرسم/.test(s) || /متعاق/.test(s);
}

function uniqueIndex<T>(
  rows: readonly T[],
  keyOf: (row: T) => string,
): Map<string, T> {
  const counts = new Map<string, number>();
  const first = new Map<string, T>();
  for (const row of rows) {
    const key = keyOf(row);
    if (!key) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
    if (!first.has(key)) first.set(key, row);
  }
  const out = new Map<string, T>();
  for (const [key, row] of first) {
    if (counts.get(key) === 1) out.set(key, row);
  }
  return out;
}

export function indexSqlPersonnelServices(rows: readonly SqlPersonnelServiceRow[]): {
  byCnas: Map<string, SqlPersonnelServiceRow>;
  byFr: Map<string, SqlPersonnelServiceRow>;
  byAr: Map<string, SqlPersonnelServiceRow>;
  byFrFull: Map<string, SqlPersonnelServiceRow>;
  byArFull: Map<string, SqlPersonnelServiceRow>;
} {
  return {
    byCnas: uniqueIndex(rows, (r) => digitsOnly(r.cnas_emp)),
    byFr: uniqueIndex(
      rows,
      (r) => `${normalizePersonKey(r.nom_fr)}|${normalizePersonKey(r.prenom_fr)}`,
    ),
    byAr: uniqueIndex(
      rows,
      (r) => `${normalizePersonKey(r.nom_emp)}|${normalizePersonKey(r.prenom_emp)}`,
    ),
    byFrFull: uniqueIndex(rows, (r) =>
      normalizePersonKey(`${r.nom_fr ?? ''} ${r.prenom_fr ?? ''}`),
    ),
    byArFull: uniqueIndex(rows, (r) =>
      normalizePersonKey(`${r.nom_emp ?? ''} ${r.prenom_emp ?? ''}`),
    ),
  };
}

export function matchSqlPersonnelService(
  employee: LiveEmployeeServiceRow,
  index: ReturnType<typeof indexSqlPersonnelServices>,
): string | null {
  const cnas = digitsOnly(employee.cnas_number);
  const frKey = `${normalizePersonKey(employee.last_name_fr)}|${normalizePersonKey(employee.first_name_fr)}`;
  const arKey = `${normalizePersonKey(employee.last_name_ar)}|${normalizePersonKey(employee.first_name_ar)}`;
  const frFull = normalizePersonKey(
    `${employee.last_name_fr ?? ''} ${employee.first_name_fr ?? ''}`,
  );
  const arFull = normalizePersonKey(
    `${employee.last_name_ar ?? ''} ${employee.first_name_ar ?? ''}`,
  );
  const hit =
    (cnas ? index.byCnas.get(cnas) : undefined) ??
    (frKey !== '|' ? index.byFr.get(frKey) : undefined) ??
    (arKey !== '|' ? index.byAr.get(arKey) : undefined) ??
    (arFull ? index.byArFull.get(arFull) : undefined) ??
    (frFull ? index.byFrFull.get(frFull) : undefined);
  const label = stripServiceTatweel(hit?.service_emp);
  return label || null;
}

/**
 * Replace Paradox roster buckets with the SQL office service.
 * Leaves a real service already stored on the worker.
 */
export function planSqlPersonnelServiceOverlay(
  employees: readonly LiveEmployeeServiceRow[],
  sqlRows: readonly SqlPersonnelServiceRow[],
): SqlPersonnelServicePlan[] {
  const index = indexSqlPersonnelServices(sqlRows);
  const out: SqlPersonnelServicePlan[] = [];
  for (const employee of employees) {
    const current = stripServiceTatweel(employee.service_label);
    if (current && !isParadoxRosterServiceLabel(current)) continue;
    const serviceLabel = matchSqlPersonnelService(employee, index);
    if (!serviceLabel || isParadoxRosterServiceLabel(serviceLabel)) continue;
    out.push({ employeeId: employee.id, serviceLabel });
  }
  return out;
}

/** Print / list label: hide Paradox roster buckets so المصلحة is a real office service. */
export function displayOfficeServiceLabel(value: string | null | undefined): string {
  const s = stripServiceTatweel(value);
  if (!s || isParadoxRosterServiceLabel(s)) return '';
  return s;
}

/** Employee ids still sitting on a Paradox roster bucket after the office-service overlay. */
export function employeeIdsOnParadoxRosterService(
  employees: readonly LiveEmployeeServiceRow[],
  overlayedIds: ReadonlySet<string>,
): string[] {
  const out: string[] = [];
  for (const employee of employees) {
    if (overlayedIds.has(employee.id)) continue;
    if (!isParadoxRosterServiceLabel(employee.service_label)) continue;
    out.push(employee.id);
  }
  return out;
}
