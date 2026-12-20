-- Migration 026: confirmed pay-data snapshot (RH edits live data, comptable confirms).
-- Payroll reads employee_payroll_snapshot; RH/personnel reports keep reading live employees/employee_career.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS employee_payroll_snapshot (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL UNIQUE REFERENCES employees(id),
  grade_id TEXT,
  category_no INTEGER,
  echelon INTEGER,
  base_index INTEGER,
  echelon_index INTEGER,
  poste_superieur_index INTEGER,
  children_count INTEGER,
  children_over_10 INTEGER,
  spouse_unemployed INTEGER,
  marital_status TEXT,
  is_handicapped INTEGER,
  filiere_code TEXT,
  employment_type TEXT,
  payment_method_id TEXT,
  bank_account_enc TEXT,
  confirmed_by TEXT,
  confirmed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_payroll_snapshot_employee
  ON employee_payroll_snapshot(employee_id);

CREATE TABLE IF NOT EXISTS payroll_change_log (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL REFERENCES employees(id),
  before_json TEXT,
  after_json TEXT,
  confirmed_by TEXT,
  confirmed_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_payroll_change_log_employee
  ON payroll_change_log(employee_id, confirmed_at);

-- Day-one backfill: snapshot = current live data, so nothing changes for payroll.
INSERT OR IGNORE INTO employee_payroll_snapshot (
  id, employee_id,
  grade_id, category_no, echelon, base_index, echelon_index, poste_superieur_index,
  children_count, children_over_10, spouse_unemployed, marital_status, is_handicapped,
  filiere_code, employment_type, payment_method_id, bank_account_enc,
  confirmed_by, confirmed_at, created_at, updated_at, is_deleted, is_synced
)
SELECT
  e.id, e.id,
  c.grade_id, c.category_no, c.echelon, c.base_index, c.echelon_index, c.poste_superieur_index,
  e.children_count, e.children_over_10, e.spouse_unemployed, e.marital_status, e.is_handicapped,
  e.filiere_code, e.employment_type, e.payment_method_id, e.bank_account_enc,
  'migration-026', datetime('now'), datetime('now'), datetime('now'), 0, 0
FROM employees e
LEFT JOIN employee_career c ON c.id = (
  SELECT c2.id FROM employee_career c2
  WHERE c2.employee_id = e.id AND c2.is_deleted = 0 AND c2.effective_to IS NULL
  ORDER BY c2.updated_at DESC
  LIMIT 1
)
WHERE e.is_deleted = 0;
