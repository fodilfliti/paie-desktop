/**
 * Pay-affecting worker data — confirmed snapshot vs live (RH) data.
 *
 * RH edits `employees` / `employee_career` freely (live). Payroll reads
 * `employee_payroll_snapshot` (last data confirmed by comptable/admin). A worker is
 * "pending" while live differs from the snapshot.
 */

import { normalizeMaritalStatus } from './engine';

export const PAYROLL_SNAPSHOT_TABLE = 'employee_payroll_snapshot';
export const PAYROLL_CHANGE_LOG_TABLE = 'payroll_change_log';

export type PayFieldSource = 'employee' | 'career';

/** How the UI should render a value. */
export type PayFieldKind = 'int' | 'bool' | 'text' | 'grade' | 'payment' | 'secret';

export interface PayFieldDef {
  key: string;
  source: PayFieldSource;
  kind: PayFieldKind;
  /** null counts as 0 when comparing (counts / flags default to 0). */
  nullAsZero?: boolean;
  label_ar: string;
  label_fr: string;
}

export const PAY_FIELD_DEFS = [
  { key: 'grade_id', source: 'career', kind: 'grade', label_ar: 'الرتبة', label_fr: 'Grade' },
  { key: 'category_no', source: 'career', kind: 'int', label_ar: 'الصنف', label_fr: 'Catégorie' },
  { key: 'echelon', source: 'career', kind: 'int', label_ar: 'الدرجة', label_fr: 'Échelon' },
  { key: 'base_index', source: 'career', kind: 'int', label_ar: 'الرقم الاستدلالي القاعدي', label_fr: 'Indice de base' },
  { key: 'echelon_index', source: 'career', kind: 'int', label_ar: 'الرقم الاستدلالي للدرجة', label_fr: 'Indice échelon' },
  { key: 'poste_superieur_index', source: 'career', kind: 'int', label_ar: 'المنصب العالي (نقاط)', label_fr: 'Poste supérieur (pts)' },
  { key: 'children_count', source: 'employee', kind: 'int', nullAsZero: true, label_ar: 'عدد الأولاد', label_fr: 'Enfants' },
  { key: 'children_over_10', source: 'employee', kind: 'int', nullAsZero: true, label_ar: 'أولاد فوق 10 سنوات', label_fr: 'Enfants > 10 ans' },
  { key: 'spouse_unemployed', source: 'employee', kind: 'bool', nullAsZero: true, label_ar: 'زوج(ة) بدون عمل', label_fr: 'Conjoint sans emploi' },
  { key: 'marital_status', source: 'employee', kind: 'text', label_ar: 'الحالة العائلية', label_fr: 'Situation familiale' },
  { key: 'is_handicapped', source: 'employee', kind: 'bool', nullAsZero: true, label_ar: 'معاق', label_fr: 'Handicapé' },
  { key: 'filiere_code', source: 'employee', kind: 'text', label_ar: 'السلك / الشعبة', label_fr: 'Filière' },
  { key: 'employment_type', source: 'employee', kind: 'text', label_ar: 'نوع التوظيف', label_fr: 'Type d’emploi' },
  { key: 'payment_method_id', source: 'employee', kind: 'payment', label_ar: 'طريقة الدفع', label_fr: 'Mode de paiement' },
  { key: 'bank_account_enc', source: 'employee', kind: 'secret', label_ar: 'رقم الحساب', label_fr: 'N° de compte' },
  { key: 'regie_da', source: 'employee', kind: 'int', nullAsZero: true, label_ar: 'علاوة مسؤول الصندوق', label_fr: 'Indemnité de régie' },
] as const satisfies readonly PayFieldDef[];

export type PayFieldKey = (typeof PAY_FIELD_DEFS)[number]['key'];
export type PayFieldValue = string | number | null;
export type PayFieldValues = Record<PayFieldKey, PayFieldValue>;

export const PAY_FIELD_KEYS: readonly PayFieldKey[] = PAY_FIELD_DEFS.map((d) => d.key);

const DEF_BY_KEY = new Map<string, PayFieldDef>(
  (PAY_FIELD_DEFS as readonly PayFieldDef[]).map((d) => [d.key, d]),
);

export function payFieldDef(key: PayFieldKey): PayFieldDef {
  return DEF_BY_KEY.get(key)!;
}

export function emptyPayValues(): PayFieldValues {
  const out = {} as PayFieldValues;
  for (const k of PAY_FIELD_KEYS) out[k] = null;
  return out;
}

/** Pick pay fields from any row-like object (missing → null). */
export function readPayFields(row: Partial<Record<string, unknown>> | null | undefined): PayFieldValues {
  const out = emptyPayValues();
  if (!row) return out;
  for (const k of PAY_FIELD_KEYS) {
    const v = row[k];
    out[k] = v === undefined || v === null ? null : (v as string | number);
  }
  return out;
}

function normalizeEmploymentTypeForCompare(raw: string): string {
  const s = raw.toLowerCase();
  if (s.includes('contrat') || s.includes('متعاق')) return 'contractuel';
  if (s.includes('titul') || s.includes('employ') || s.includes('مرسم') || s === '1') {
    return 'titulaire';
  }
  return s;
}

function normalizeForCompare(def: PayFieldDef, v: PayFieldValue | undefined): string {
  if (v === null || v === undefined || v === '') return def.nullAsZero ? '0' : '';
  if (typeof v === 'number') return String(v);
  const trimmed = String(v).trim();
  if (trimmed === '') return def.nullAsZero ? '0' : '';
  if (def.kind === 'int' || def.kind === 'bool') {
    const n = Number(trimmed);
    if (Number.isFinite(n)) return String(n);
  }
  // Same meaning, different spelling (Paradox codes vs form values) must not count as an edit.
  if (def.key === 'marital_status') {
    return normalizeMaritalStatus(trimmed) ?? trimmed;
  }
  if (def.key === 'employment_type') {
    return normalizeEmploymentTypeForCompare(trimmed);
  }
  if (def.key === 'filiere_code') {
    return trimmed.toLowerCase();
  }
  return trimmed;
}

export function payValuesEqual(key: PayFieldKey, a: PayFieldValue, b: PayFieldValue): boolean {
  const def = payFieldDef(key);
  return normalizeForCompare(def, a) === normalizeForCompare(def, b);
}

export interface PayFieldDiff {
  key: PayFieldKey;
  kind: PayFieldKind;
  label_ar: string;
  label_fr: string;
  before: PayFieldValue;
  after: PayFieldValue;
}

/** Fields whose value differs between the confirmed snapshot and live data. */
export function diffPayFields(
  confirmed: Partial<Record<string, unknown>> | null | undefined,
  live: Partial<Record<string, unknown>> | null | undefined,
): PayFieldDiff[] {
  const a = readPayFields(confirmed);
  const b = readPayFields(live);
  const out: PayFieldDiff[] = [];
  for (const def of PAY_FIELD_DEFS as readonly PayFieldDef[]) {
    const key = def.key as PayFieldKey;
    if (!payValuesEqual(key, a[key], b[key])) {
      out.push({
        key,
        kind: def.kind,
        label_ar: def.label_ar,
        label_fr: def.label_fr,
        before: a[key],
        after: b[key],
      });
    }
  }
  return out;
}

/* ───────────────────────── SQL builders (pure strings) ───────────────────────── */

export interface PayAliases {
  emp?: string;
  career?: string;
  snap?: string;
}

/**
 * Value of a pay field as payroll sees it: snapshot when the worker has one,
 * live data otherwise (new hires are not blocked until their first Calculate).
 */
export function payFieldSql(key: PayFieldKey, aliases: PayAliases = {}): string {
  const e = aliases.emp ?? 'e';
  const c = aliases.career ?? 'c';
  const s = aliases.snap ?? 'snap';
  const def = payFieldDef(key);
  const live = def.source === 'career' ? `${c}.${key}` : `${e}.${key}`;
  return `(CASE WHEN ${s}.employee_id IS NOT NULL THEN ${s}.${key} ELSE ${live} END)`;
}

/** JOIN fragment for the snapshot (alias `snap`). */
export function payrollSnapshotJoinSql(empAlias = 'e', snapAlias = 'snap'): string {
  return `LEFT JOIN ${PAYROLL_SNAPSHOT_TABLE} ${snapAlias} ON ${snapAlias}.employee_id = ${empAlias}.id AND ${snapAlias}.is_deleted=0`;
}

/** Same career row rule payroll has always used: open-ended row, latest update. */
export function liveCareerJoinSql(empAlias = 'e', careerAlias = 'c'): string {
  return `LEFT JOIN employee_career ${careerAlias} ON ${careerAlias}.id = (
       SELECT c2.id FROM employee_career c2
       WHERE c2.employee_id = ${empAlias}.id AND c2.is_deleted=0 AND c2.effective_to IS NULL
       ORDER BY c2.updated_at DESC
       LIMIT 1
     )`;
}

function liveSelectList(): string {
  return (PAY_FIELD_DEFS as readonly PayFieldDef[])
    .map((d) => `${d.source === 'career' ? 'c' : 'e'}.${d.key} AS ${d.key}`)
    .join(', ');
}

/** Live pay data per worker (`employee_id` + all pay fields). Append WHERE / ORDER yourself. */
export function livePayDataSelectSql(): string {
  return `SELECT e.id AS employee_id, ${liveSelectList()}
     FROM employees e
     ${liveCareerJoinSql('e', 'c')}`;
}

/** Upsert snapshot rows from live data. `whereSql` filters employees (use `e.` alias). */
export function snapshotFromLiveSql(whereSql: string, mode: 'missing' | 'overwrite'): string {
  const cols = PAY_FIELD_KEYS.join(', ');
  const updates = PAY_FIELD_KEYS.map((k) => `${k}=excluded.${k}`).join(', ');
  const onConflict =
    mode === 'overwrite'
      ? `ON CONFLICT(employee_id) DO UPDATE SET ${updates},
         confirmed_by=excluded.confirmed_by, confirmed_at=excluded.confirmed_at,
         updated_at=excluded.updated_at, is_deleted=0, is_synced=0`
      : `ON CONFLICT(employee_id) DO NOTHING`;
  return `INSERT INTO ${PAYROLL_SNAPSHOT_TABLE} (
       id, employee_id, ${cols}, confirmed_by, confirmed_at,
       created_at, updated_at, is_deleted, is_synced
     )
     SELECT e.id, e.id, ${liveSelectList()}, ?, ?, ?, ?, 0, 0
     FROM employees e
     ${liveCareerJoinSql('e', 'c')}
     WHERE e.is_deleted=0 AND (${whereSql})
     ${onConflict}`;
}
