-- CCP / Trésor ASCII export org accounts (Paie_old etat10 defaults)

INSERT OR IGNORE INTO app_settings (id, key, value_plain, created_at, updated_at, is_deleted, is_synced) VALUES
('a1000001-0011-4011-8011-000000000001', 'export.ccp_debit', '00799999000030001239', datetime('now'), datetime('now'), 0, 0),
('a1000001-0011-4011-8011-000000000002', 'export.tresor_debit', '00813001681111300104', datetime('now'), datetime('now'), 0, 0),
('a1000001-0011-4011-8011-000000000003', 'export.ordonnateur_code', '107413', datetime('now'), datetime('now'), 0, 0);
