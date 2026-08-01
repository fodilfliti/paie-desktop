-- S1: local-only log of sync LWW / closed-payroll decisions for admin review.
-- Not in SYNC_TABLES — never uploaded.

CREATE TABLE IF NOT EXISTS sync_conflict_log (
  id TEXT PRIMARY KEY,
  entity_table TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  local_updated_at TEXT,
  remote_updated_at TEXT,
  op TEXT,
  reviewed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_sync_conflict_unreviewed
  ON sync_conflict_log(reviewed, created_at);
CREATE INDEX IF NOT EXISTS idx_sync_conflict_table
  ON sync_conflict_log(entity_table, created_at);
