-- Migration 014: Phase B HR — career end state + employee leaves (t_conge)
PRAGMA foreign_keys = ON;

-- Legacy type_etat end-of-career (expérience au date). Separate from employment_type (tit/cont).
ALTER TABLE employees ADD COLUMN career_state TEXT;
ALTER TABLE employees ADD COLUMN separation_date TEXT;

CREATE TABLE IF NOT EXISTS employee_leaves (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL REFERENCES employees(id),
  leave_type TEXT,
  nature TEXT,
  interim TEXT,
  date_from TEXT,
  date_to TEXT,
  days_taken REAL,
  days_remaining REAL,
  total_days REAL,
  debt_years REAL,
  address_abroad TEXT,
  leave_year INTEGER,
  cert_no INTEGER,
  cert_year INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS ix_employee_leaves_emp
  ON employee_leaves (employee_id)
  WHERE is_deleted = 0;

CREATE INDEX IF NOT EXISTS ix_employee_leaves_year
  ON employee_leaves (leave_year)
  WHERE is_deleted = 0;

CREATE INDEX IF NOT EXISTS ix_employee_absences_ym
  ON employee_absences (year, month)
  WHERE is_deleted = 0;
