-- TX4: Excel T1 imputation defaults + beneficiary accounts + hawala counter.
-- Align article codes with Classeur1 T1 golden (11110/12110 family).
-- Only rewrite articles still on the old 019 defaults so custom orgs keep overrides.

UPDATE app_settings
SET value_plain = '11110/11100', updated_at = datetime('now'), is_synced = 0
WHERE key = 'tresor.article_salary' AND is_deleted = 0 AND value_plain = '11210/11200';

UPDATE app_settings
SET value_plain = '12110/12100', updated_at = datetime('now'), is_synced = 0
WHERE key = 'tresor.article_indemnity' AND is_deleted = 0 AND value_plain = '12210/12200';

INSERT OR IGNORE INTO app_settings (id, key, value_plain, created_at, updated_at, is_deleted, is_synced) VALUES
('a1000001-0020-4020-8020-000000000001', 'tresor.chapitre', '31', datetime('now'), datetime('now'), 0, 0),
('a1000001-0020-4020-8020-000000000002', 'tresor.article_cos', '13100/13000', datetime('now'), datetime('now'), 0, 0),
('a1000001-0020-4020-8020-000000000003', 'tresor.article_other', '15130/15000', datetime('now'), datetime('now'), 0, 0),
('a1000001-0020-4020-8020-000000000004', 'tresor.cnas_beneficiary_account', '4418100000', datetime('now'), datetime('now'), 0, 0),
('a1000001-0020-4020-8020-000000000005', 'tresor.irg_beneficiary_account', '5831000000', datetime('now'), datetime('now'), 0, 0),
('a1000001-0020-4020-8020-000000000006', 'tresor.hawala_next', '1', datetime('now'), datetime('now'), 0, 0),
('a1000001-0020-4020-8020-000000000007', 'tresor.hawala_year', '', datetime('now'), datetime('now'), 0, 0),
('a1000001-0020-4020-8020-000000000008', 'tresor.hawala_auto_increment', '1', datetime('now'), datetime('now'), 0, 0);
