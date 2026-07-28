-- Migration 004: legacy SQL Server import metadata (idempotent pull / cutover)

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS legacy_id_map (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,
  legacy_pk TEXT NOT NULL,
  new_id TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  pulled_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0,
  UNIQUE(entity_type, legacy_pk)
);

CREATE TABLE IF NOT EXISTS legacy_import_runs (
  id TEXT PRIMARY KEY,
  mode TEXT NOT NULL,
  status TEXT NOT NULL,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  stats_json TEXT,
  error_text TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_legacy_id_map_new ON legacy_id_map(new_id);
CREATE INDEX IF NOT EXISTS idx_legacy_id_map_type ON legacy_id_map(entity_type);
CREATE INDEX IF NOT EXISTS idx_legacy_import_runs_started ON legacy_import_runs(started_at);
