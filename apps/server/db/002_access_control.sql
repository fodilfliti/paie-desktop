-- Epic K: remote IP/device blocks + institution lock-until (server-authoritative).
-- Not part of E2EE sync envelopes.

CREATE TABLE IF NOT EXISTS access_blocks (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL,
  ip TEXT,
  device_id TEXT,
  reason TEXT,
  blocked_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  cleared_at TIMESTAMPTZ,
  cleared_by TEXT,
  CONSTRAINT access_blocks_target_chk CHECK (ip IS NOT NULL OR device_id IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_access_blocks_active
  ON access_blocks (institution_id)
  WHERE cleared_at IS NULL;

CREATE TABLE IF NOT EXISTS access_sightings (
  institution_id TEXT NOT NULL,
  device_id TEXT NOT NULL,
  client_ip TEXT NOT NULL,
  last_seen TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (institution_id, device_id)
);

CREATE INDEX IF NOT EXISTS idx_access_sightings_ip
  ON access_sightings (institution_id, client_ip);

CREATE TABLE IF NOT EXISTS institution_locks (
  institution_id TEXT PRIMARY KEY,
  lock_until TIMESTAMPTZ NOT NULL,
  reason TEXT,
  set_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
