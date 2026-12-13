-- Titulaires keep 11110/12110 (TX4). Contractuels use LOLF 11210/12210
-- (Paie_old etat01/etat10: services 27–28). INSERT only — do not rewrite custom keys.

INSERT OR IGNORE INTO app_settings (id, key, value_plain, created_at, updated_at, is_deleted, is_synced) VALUES
('a1000001-0022-4022-8022-000000000001', 'tresor.article_salary_contractuel', '11210/11200', datetime('now'), datetime('now'), 0, 0),
('a1000001-0022-4022-8022-000000000002', 'tresor.article_indemnity_contractuel', '12210/12200', datetime('now'), datetime('now'), 0, 0);
