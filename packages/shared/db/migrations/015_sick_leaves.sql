-- Migration 015: Phase C — sick leave rows (t_maladie). Retraite list uses career_state.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS employee_sick_leaves (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL REFERENCES employees(id),
  date_from TEXT,
  date_to TEXT,
  days REAL,
  nature TEXT,
  code TEXT,
  details TEXT,
  year INTEGER,
  month INTEGER,
  is_closed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS ix_sick_leaves_emp
  ON employee_sick_leaves (employee_id)
  WHERE is_deleted = 0;

CREATE INDEX IF NOT EXISTS ix_sick_leaves_ym
  ON employee_sick_leaves (year, month)
  WHERE is_deleted = 0;
