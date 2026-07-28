-- Institutional PDF header (AR/FR) — syncable via app_settings.is_synced
-- Defaults: DTN Wilaya de Tlemcen (paie_new fr3 + operational FR)

INSERT OR IGNORE INTO app_settings (id, key, value_plain, created_at, updated_at, is_deleted, is_synced) VALUES
('a1000001-0009-4009-8009-000000000001', 'org.republic_ar', 'الجمهوريــة الجزائريــة الديمقراطيــة الشعبيــة', datetime('now'), datetime('now'), 0, 0),
('a1000001-0009-4009-8009-000000000002', 'org.republic_fr', 'République Algérienne Démocratique et Populaire', datetime('now'), datetime('now'), 0, 0),
('a1000001-0009-4009-8009-000000000003', 'org.ministry_ar', 'وزارة الداخليـة و الجــماعـات المـحليـة و التـهيئـة العــمرانيـة', datetime('now'), datetime('now'), 0, 0),
('a1000001-0009-4009-8009-000000000004', 'org.ministry_fr', 'Ministère de l’Intérieur, des Collectivités Locales et de l’Aménagement du Territoire', datetime('now'), datetime('now'), 0, 0),
('a1000001-0009-4009-8009-000000000005', 'org.direction_ar', 'المـديـرية العــامة للمـواصلات السلكـيـة و اللاسلكـيـة الوطنيـة', datetime('now'), datetime('now'), 0, 0),
('a1000001-0009-4009-8009-000000000006', 'org.direction_fr', 'Direction Générale des Transmissions Nationales', datetime('now'), datetime('now'), 0, 0),
('a1000001-0009-4009-8009-000000000007', 'org.office_ar', 'مديرية المواصلات السلكية و اللاسلكية الوطنية لولاية تلمسان', datetime('now'), datetime('now'), 0, 0),
('a1000001-0009-4009-8009-000000000008', 'org.office_fr', 'Direction des Transmissions Nationales — Wilaya de Tlemcen', datetime('now'), datetime('now'), 0, 0),
('a1000001-0009-4009-8009-000000000009', 'org.office_secondary_ar', 'آمر بالصرف الثانوي', datetime('now'), datetime('now'), 0, 0),
('a1000001-0009-4009-8009-00000000000a', 'org.office_secondary_fr', 'Ordonnateur secondaire', datetime('now'), datetime('now'), 0, 0),
('a1000001-0009-4009-8009-00000000000b', 'org.place_ar', 'تلمسان', datetime('now'), datetime('now'), 0, 0),
('a1000001-0009-4009-8009-00000000000c', 'org.place_fr', 'Tlemcen', datetime('now'), datetime('now'), 0, 0);
