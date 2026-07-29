-- OjorDesk sync store: ciphertext + routing metadata only (no E2EE key).

CREATE TABLE IF NOT EXISTS sync_records (
  institution_id TEXT NOT NULL,
  entity_table TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  payload_enc TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  device_id TEXT,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (institution_id, entity_table, entity_id)
);

CREATE INDEX IF NOT EXISTS idx_sync_records_updated
  ON sync_records (institution_id, updated_at);

CREATE TABLE IF NOT EXISTS sync_media (
  institution_id TEXT NOT NULL,
  file_id TEXT NOT NULL,
  owner_entity TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  mime TEXT,
  content_hash TEXT,
  payload_enc TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  device_id TEXT,
  PRIMARY KEY (institution_id, file_id)
);
