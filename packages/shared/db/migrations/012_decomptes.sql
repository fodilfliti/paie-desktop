-- Migration 012: settlement "Décomptes" (Paie_old decomptes.db) — NOT تفصيل الحساب prints
PRAGMA foreign_keys = ON;

-- One period = calendar month (legacy MOIS_ANNEE MMYYYY, Size 6)
CREATE TABLE IF NOT EXISTS decompte_periods (
  id TEXT PRIMARY KEY,
  year INTEGER NOT NULL,
  month INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
  status TEXT NOT NULL DEFAULT 'draft',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_decompte_periods_year_month
  ON decompte_periods (year, month)
  WHERE is_deleted = 0;

-- Line amounts stored as in Paradox (net is stored, not recomputed at rest)
-- Bank/account/name resolved from employees at export/print time (sql3 join pattern)
CREATE TABLE IF NOT EXISTS decompte_lines (
  id TEXT PRIMARY KEY,
  period_id TEXT NOT NULL REFERENCES decompte_periods(id),
  employee_id TEXT NOT NULL REFERENCES employees(id),
  base REAL NOT NULL DEFAULT 0,
  irg REAL NOT NULL DEFAULT 0,
  montant REAL NOT NULL DEFAULT 0,
  ifr REAL NOT NULL DEFAULT 0,
  ss REAL NOT NULL DEFAULT 0,
  net REAL NOT NULL DEFAULT 0,
  note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_decompte_lines_period_emp
  ON decompte_lines (period_id, employee_id)
  WHERE is_deleted = 0;

CREATE INDEX IF NOT EXISTS ix_decompte_lines_period
  ON decompte_lines (period_id)
  WHERE is_deleted = 0;
