-- P5: reshape offline_outbox from field-level audit to record-level sync envelope.
-- Safe: table was never written by application code before this migration.

DROP TABLE IF EXISTS offline_outbox_new;
CREATE TABLE offline_outbox_new (
  id TEXT PRIMARY KEY,
  entity_table TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  op TEXT NOT NULL CHECK (op IN ('upsert', 'delete')),
  payload_enc TEXT NOT NULL,
  updated_at_source TEXT NOT NULL,
  device_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

DROP TABLE IF EXISTS offline_outbox;
ALTER TABLE offline_outbox_new RENAME TO offline_outbox;

CREATE INDEX IF NOT EXISTS idx_outbox_unsynced ON offline_outbox(is_synced);
CREATE INDEX IF NOT EXISTS idx_outbox_entity ON offline_outbox(entity_table, entity_id);
