-- Migration 001: modern local-first payroll schema (SQLite)
-- Do NOT mirror legacy SQL Server column names blindly.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  applied_at TEXT NOT NULL
);

-- ========== PLATFORM ==========
CREATE TABLE IF NOT EXISTS roles (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name_ar TEXT NOT NULL,
  name_fr TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS user_roles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  role_id TEXT NOT NULL REFERENCES roles(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0,
  UNIQUE(user_id, role_id)
);

CREATE TABLE IF NOT EXISTS app_settings (
  id TEXT PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  value_enc TEXT,
  value_plain TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS offline_outbox (
  id TEXT PRIMARY KEY,
  entity_table TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  field_name TEXT NOT NULL,
  old_value_enc TEXT,
  new_value_enc TEXT,
  updated_at_source TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  entity_table TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  field_name TEXT NOT NULL,
  old_value_enc TEXT,
  new_value_enc TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS media_files (
  id TEXT PRIMARY KEY,
  owner_entity TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  relative_path TEXT NOT NULL,
  content_hash TEXT,
  mime TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

-- ========== REFERENCE / STATUTORY ==========
CREATE TABLE IF NOT EXISTS ref_point_value (
  id TEXT PRIMARY KEY,
  value_da REAL NOT NULL,
  effective_from TEXT NOT NULL,
  effective_to TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS ref_ss_rate (
  id TEXT PRIMARY KEY,
  employee_rate REAL NOT NULL,
  employer_rate REAL,
  effective_from TEXT NOT NULL,
  effective_to TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS ref_irg_band (
  id TEXT PRIMARY KEY,
  version_code TEXT NOT NULL,
  annual_from REAL NOT NULL,
  annual_to REAL,
  rate REAL NOT NULL,
  sort_order INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS ref_irg_rule (
  id TEXT PRIMARY KEY,
  version_code TEXT NOT NULL,
  key TEXT NOT NULL,
  value_real REAL,
  value_text TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0,
  UNIQUE(version_code, key)
);

CREATE TABLE IF NOT EXISTS ref_payroll_constant (
  id TEXT PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  value_real REAL NOT NULL,
  unit TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS ref_category_scale (
  id TEXT PRIMARY KEY,
  category_no INTEGER NOT NULL UNIQUE,
  base_index INTEGER NOT NULL,
  e1 INTEGER, e2 INTEGER, e3 INTEGER, e4 INTEGER,
  e5 INTEGER, e6 INTEGER, e7 INTEGER, e8 INTEGER,
  e9 INTEGER, e10 INTEGER, e11 INTEGER, e12 INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS ref_grade (
  id TEXT PRIMARY KEY,
  code TEXT,
  name_ar TEXT NOT NULL,
  name_fr TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS ref_corps_filiere (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name_ar TEXT NOT NULL,
  name_fr TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS ref_allowance_type (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name_ar TEXT NOT NULL,
  name_fr TEXT NOT NULL,
  is_taxable INTEGER NOT NULL DEFAULT 1,
  is_ss_base INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS ref_allowance_rule (
  id TEXT PRIMARY KEY,
  allowance_type_id TEXT NOT NULL REFERENCES ref_allowance_type(id),
  filiere_code TEXT,
  category_min INTEGER,
  category_max INTEGER,
  rate REAL,
  flat_amount REAL,
  formula_key TEXT,
  effective_from TEXT,
  effective_to TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS ref_payment_method (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name_ar TEXT NOT NULL,
  name_fr TEXT NOT NULL,
  legacy_ar_abbr TEXT,
  is_bank_transfer INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS ref_bank (
  id TEXT PRIMARY KEY,
  code TEXT,
  abr_ar TEXT,
  abr_fr TEXT,
  default_account TEXT,
  payment_method_id TEXT REFERENCES ref_payment_method(id),
  legacy_code TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS ref_service (
  id TEXT PRIMARY KEY,
  name_ar TEXT NOT NULL,
  name_fr TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

-- ========== HR ==========
CREATE TABLE IF NOT EXISTS employees (
  id TEXT PRIMARY KEY,
  matricule TEXT,
  nin TEXT,
  last_name_ar TEXT,
  first_name_ar TEXT,
  last_name_fr TEXT,
  first_name_fr TEXT,
  birth_date TEXT,
  birth_place TEXT,
  address TEXT,
  phone TEXT,
  cnas_number TEXT,
  hire_date TEXT,
  employment_type TEXT,
  filiere_code TEXT,
  status_code TEXT,
  marital_status TEXT,
  spouse_unemployed INTEGER DEFAULT 0,
  children_count INTEGER DEFAULT 0,
  children_over_10 INTEGER DEFAULT 0,
  gender TEXT,
  service_id TEXT REFERENCES ref_service(id),
  payment_method_id TEXT REFERENCES ref_payment_method(id),
  bank_id TEXT REFERENCES ref_bank(id),
  bank_account_enc TEXT,
  is_handicapped INTEGER NOT NULL DEFAULT 0,
  avatar_media_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS employee_career (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL REFERENCES employees(id),
  grade_id TEXT REFERENCES ref_grade(id),
  category_no INTEGER,
  echelon INTEGER,
  base_index INTEGER,
  echelon_index INTEGER,
  poste_superieur_index INTEGER,
  effective_from TEXT NOT NULL,
  effective_to TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS employee_dependents (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL REFERENCES employees(id),
  full_name TEXT,
  birth_date TEXT,
  gender TEXT,
  in_school INTEGER DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS employee_absences (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL REFERENCES employees(id),
  type_code TEXT,
  date_from TEXT,
  date_to TEXT,
  days REAL,
  reason TEXT,
  year INTEGER,
  month INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

-- ========== PAYROLL ==========
CREATE TABLE IF NOT EXISTS payroll_runs (
  id TEXT PRIMARY KEY,
  year INTEGER NOT NULL,
  month INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0,
  UNIQUE(year, month)
);

CREATE TABLE IF NOT EXISTS payslips (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES payroll_runs(id),
  employee_id TEXT NOT NULL REFERENCES employees(id),
  base_salary_enc TEXT,
  iep_enc TEXT,
  gross_enc TEXT,
  ss_enc TEXT,
  taxable_enc TEXT,
  irg_enc TEXT,
  net_enc TEXT,
  note_rendement REAL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0,
  UNIQUE(run_id, employee_id)
);

CREATE TABLE IF NOT EXISTS payslip_lines (
  id TEXT PRIMARY KEY,
  payslip_id TEXT NOT NULL REFERENCES payslips(id),
  line_kind TEXT NOT NULL,
  allowance_type_id TEXT REFERENCES ref_allowance_type(id),
  code TEXT NOT NULL,
  label_ar TEXT,
  label_fr TEXT,
  amount_enc TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS employee_bonuses (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL REFERENCES employees(id),
  allowance_type_id TEXT NOT NULL REFERENCES ref_allowance_type(id),
  amount_enc TEXT,
  rate REAL,
  year INTEGER,
  month INTEGER,
  note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS payroll_aggregates (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES payroll_runs(id),
  bank_id TEXT REFERENCES ref_bank(id),
  payment_method_id TEXT REFERENCES ref_payment_method(id),
  employment_type TEXT,
  total_net_enc TEXT,
  total_ss_enc TEXT,
  total_irg_enc TEXT,
  total_gross_enc TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_employees_matricule ON employees(matricule);
CREATE INDEX IF NOT EXISTS idx_payslips_run ON payslips(run_id);
CREATE INDEX IF NOT EXISTS idx_payslip_lines_payslip ON payslip_lines(payslip_id);
CREATE INDEX IF NOT EXISTS idx_outbox_unsynced ON offline_outbox(is_synced);
CREATE INDEX IF NOT EXISTS idx_career_employee ON employee_career(employee_id);
