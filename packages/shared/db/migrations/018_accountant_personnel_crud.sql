-- Opt-in: allow accountant role to CRUD workers (personnel). Default off.
INSERT OR IGNORE INTO app_settings (id, key, value_plain, created_at, updated_at, is_deleted, is_synced) VALUES
('a1000001-0018-4018-8018-000000000001', 'accountant_can_edit_personnel', 'false', datetime('now'), datetime('now'), 0, 0);
