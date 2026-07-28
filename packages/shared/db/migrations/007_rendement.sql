-- Migration 007: quarterly rendement (prime de rendement)
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS rendement_periods (
  id TEXT PRIMARY KEY,
  year INTEGER NOT NULL,
  quarter INTEGER NOT NULL CHECK (quarter BETWEEN 1 AND 4),
  status TEXT NOT NULL DEFAULT 'draft',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_rendement_periods_year_q
  ON rendement_periods (year, quarter)
  WHERE is_deleted = 0;

CREATE TABLE IF NOT EXISTS rendement_lines (
  id TEXT PRIMARY KEY,
  period_id TEXT NOT NULL REFERENCES rendement_periods(id),
  employee_id TEXT NOT NULL REFERENCES employees(id),
  note REAL NOT NULL DEFAULT 30,
  absence_days REAL NOT NULL DEFAULT 0,
  base_salary REAL NOT NULL DEFAULT 0,
  iep REAL NOT NULL DEFAULT 0,
  brut_mensuel REAL NOT NULL DEFAULT 0,
  brut_trimestriel REAL NOT NULL DEFAULT 0,
  ss REAL NOT NULL DEFAULT 0,
  irg REAL NOT NULL DEFAULT 0,
  absence_deduction REAL NOT NULL DEFAULT 0,
  total_deductions REAL NOT NULL DEFAULT 0,
  net REAL NOT NULL DEFAULT 0,
  net_mensuel REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_rendement_lines_period_emp
  ON rendement_lines (period_id, employee_id)
  WHERE is_deleted = 0;

CREATE INDEX IF NOT EXISTS ix_rendement_lines_period
  ON rendement_lines (period_id)
  WHERE is_deleted = 0;
