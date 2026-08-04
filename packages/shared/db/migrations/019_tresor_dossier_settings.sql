-- Trésor dossier print meta (shared across R1/R2/R3). Syncable via app_settings.

INSERT OR IGNORE INTO app_settings (id, key, value_plain, created_at, updated_at, is_deleted, is_synced) VALUES
('a1000001-0019-4019-8019-000000000001', 'tresor.treasurer_ar', 'أمين الخزينة لولاية تلمسان', datetime('now'), datetime('now'), 0, 0),
('a1000001-0019-4019-8019-000000000002', 'tresor.treasurer_fr', 'Trésorier de la Wilaya de Tlemcen', datetime('now'), datetime('now'), 0, 0),
('a1000001-0019-4019-8019-000000000003', 'tresor.compte_tresor', '12-3000', datetime('now'), datetime('now'), 0, 0),
('a1000001-0019-4019-8019-000000000004', 'tresor.rit', '00813001913100002192', datetime('now'), datetime('now'), 0, 0),
('a1000001-0019-4019-8019-000000000005', 'tresor.nif', '', datetime('now'), datetime('now'), 0, 0),
('a1000001-0019-4019-8019-000000000006', 'tresor.program_portfolio', '005', datetime('now'), datetime('now'), 0, 0),
('a1000001-0019-4019-8019-000000000007', 'tresor.program', '019', datetime('now'), datetime('now'), 0, 0),
('a1000001-0019-4019-8019-000000000008', 'tresor.sub_program', '2013', datetime('now'), datetime('now'), 0, 0),
('a1000001-0019-4019-8019-000000000009', 'tresor.activity', '02', datetime('now'), datetime('now'), 0, 0),
('a1000001-0019-4019-8019-00000000000a', 'tresor.sub_activity', '000', datetime('now'), datetime('now'), 0, 0),
('a1000001-0019-4019-8019-00000000000b', 'tresor.cos_account', '00813001113000024138', datetime('now'), datetime('now'), 0, 0),
('a1000001-0019-4019-8019-00000000000c', 'tresor.cnas_account', '', datetime('now'), datetime('now'), 0, 0),
('a1000001-0019-4019-8019-00000000000d', 'tresor.article_salary', '11210/11200', datetime('now'), datetime('now'), 0, 0),
('a1000001-0019-4019-8019-00000000000e', 'tresor.article_indemnity', '12210/12200', datetime('now'), datetime('now'), 0, 0),
('a1000001-0019-4019-8019-00000000000f', 'tresor.article_family', '15110/15000', datetime('now'), datetime('now'), 0, 0);
