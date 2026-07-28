-- Migration 003: reference seeds from SQL Server personnel (paie_new)
-- Categories, grades, banks (delta), services, posts, poste superieur
-- No employee/payslip PII. valeur du point confirmed = 45.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS ref_category_scale_ancienne (
  id TEXT PRIMARY KEY,
  category_no INTEGER NOT NULL UNIQUE,
  base_index INTEGER NOT NULL,
  e1 INTEGER, e2 INTEGER, e3 INTEGER, e4 INTEGER,
  e5 INTEGER, e6 INTEGER, e7 INTEGER, e8 INTEGER,
  e9 INTEGER, e10 INTEGER, e11 INTEGER, e12 INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS ref_post (
  id TEXT PRIMARY KEY,
  name_ar TEXT NOT NULL,
  name_fr TEXT,
  category_no INTEGER,
  filiere_code TEXT,
  legacy_id INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS ref_poste_superieur (
  id TEXT PRIMARY KEY,
  name_ar TEXT NOT NULL,
  points INTEGER NOT NULL,
  scale_code TEXT NOT NULL,
  legacy_id INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  is_synced INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_ref_post_category ON ref_post(category_no);
CREATE INDEX IF NOT EXISTS idx_ref_ps_scale ON ref_poste_superieur(scale_code);

INSERT OR IGNORE INTO ref_category_scale (id, category_no, base_index, e1, e2, e3, e4, e5, e6, e7, e8, e9, e10, e11, e12, created_at, updated_at) VALUES
('aaaaaaaa-aaaa-4aaa-8aaa-000000000001', 1, 400, 20, 40, 60, 80, 100, 120, 140, 160, 180, 200, 220, 240, datetime('now'), datetime('now')),
('aaaaaaaa-aaaa-4aaa-8aaa-000000000002', 2, 419, 21, 42, 63, 84, 105, 126, 147, 168, 189, 210, 230, 251, datetime('now'), datetime('now')),
('aaaaaaaa-aaaa-4aaa-8aaa-000000000003', 3, 440, 22, 44, 66, 88, 110, 132, 154, 176, 198, 220, 242, 264, datetime('now'), datetime('now')),
('aaaaaaaa-aaaa-4aaa-8aaa-000000000004', 4, 463, 23, 46, 69, 93, 116, 139, 162, 185, 208, 232, 255, 278, datetime('now'), datetime('now')),
('aaaaaaaa-aaaa-4aaa-8aaa-000000000005', 5, 488, 24, 49, 73, 98, 122, 146, 171, 195, 220, 244, 268, 293, datetime('now'), datetime('now')),
('aaaaaaaa-aaaa-4aaa-8aaa-000000000006', 6, 515, 26, 52, 77, 103, 129, 155, 180, 206, 232, 258, 283, 309, datetime('now'), datetime('now')),
('aaaaaaaa-aaaa-4aaa-8aaa-000000000007', 7, 548, 27, 55, 82, 110, 137, 164, 192, 219, 247, 274, 301, 329, datetime('now'), datetime('now')),
('aaaaaaaa-aaaa-4aaa-8aaa-000000000008', 8, 579, 29, 58, 87, 116, 145, 174, 203, 232, 261, 290, 318, 347, datetime('now'), datetime('now')),
('aaaaaaaa-aaaa-4aaa-8aaa-000000000009', 9, 618, 31, 62, 93, 124, 155, 185, 216, 247, 278, 309, 340, 371, datetime('now'), datetime('now')),
('aaaaaaaa-aaaa-4aaa-8aaa-000000000010', 10, 653, 33, 65, 98, 131, 163, 196, 229, 261, 294, 327, 359, 392, datetime('now'), datetime('now')),
('aaaaaaaa-aaaa-4aaa-8aaa-000000000011', 11, 698, 35, 70, 105, 140, 175, 209, 244, 279, 314, 349, 384, 419, datetime('now'), datetime('now')),
('aaaaaaaa-aaaa-4aaa-8aaa-000000000012', 12, 737, 37, 74, 111, 147, 184, 221, 258, 295, 332, 369, 405, 442, datetime('now'), datetime('now')),
('aaaaaaaa-aaaa-4aaa-8aaa-000000000013', 13, 778, 39, 78, 117, 156, 195, 233, 272, 311, 350, 389, 428, 467, datetime('now'), datetime('now')),
('aaaaaaaa-aaaa-4aaa-8aaa-000000000014', 14, 821, 41, 82, 123, 164, 205, 246, 287, 328, 369, 411, 452, 493, datetime('now'), datetime('now')),
('aaaaaaaa-aaaa-4aaa-8aaa-000000000015', 15, 866, 43, 87, 130, 173, 217, 260, 303, 346, 390, 433, 476, 520, datetime('now'), datetime('now')),
('aaaaaaaa-aaaa-4aaa-8aaa-000000000016', 16, 913, 46, 91, 137, 183, 228, 274, 320, 365, 411, 457, 502, 548, datetime('now'), datetime('now')),
('aaaaaaaa-aaaa-4aaa-8aaa-000000000017', 17, 887, 44, 89, 133, 177, 222, 266, 310, 355, 399, 444, 488, 532, datetime('now'), datetime('now'));

INSERT OR IGNORE INTO ref_category_scale_ancienne (id, category_no, base_index, e1, e2, e3, e4, e5, e6, e7, e8, e9, e10, e11, e12, created_at, updated_at) VALUES
('aaaaaaaa-aaaa-4aaa-9aaa-000000000001', 1, 250, 13, 25, 38, 50, 63, 75, 88, 100, 113, 125, 138, 150, datetime('now'), datetime('now')),
('aaaaaaaa-aaaa-4aaa-9aaa-000000000002', 2, 269, 14, 27, 41, 54, 68, 81, 95, 108, 122, 135, 148, 161, datetime('now'), datetime('now')),
('aaaaaaaa-aaaa-4aaa-9aaa-000000000003', 3, 290, 15, 29, 44, 58, 73, 87, 102, 116, 131, 145, 160, 174, datetime('now'), datetime('now')),
('aaaaaaaa-aaaa-4aaa-9aaa-000000000004', 4, 313, 16, 31, 47, 63, 79, 94, 110, 125, 141, 157, 173, 188, datetime('now'), datetime('now')),
('aaaaaaaa-aaaa-4aaa-9aaa-000000000005', 5, 338, 17, 34, 51, 68, 85, 101, 119, 135, 153, 169, 186, 203, datetime('now'), datetime('now')),
('aaaaaaaa-aaaa-4aaa-9aaa-000000000006', 6, 365, 19, 37, 55, 73, 92, 110, 128, 146, 165, 183, 201, 219, datetime('now'), datetime('now')),
('aaaaaaaa-aaaa-4aaa-9aaa-000000000007', 7, 398, 20, 40, 60, 80, 100, 119, 140, 159, 180, 199, 219, 239, datetime('now'), datetime('now')),
('aaaaaaaa-aaaa-4aaa-9aaa-000000000008', 8, 429, 22, 43, 65, 86, 108, 129, 151, 172, 194, 215, 236, 255, datetime('now'), datetime('now')),
('aaaaaaaa-aaaa-4aaa-9aaa-000000000009', 9, 468, 24, 47, 71, 94, 118, 140, 164, 187, 211, 234, 258, 281, datetime('now'), datetime('now')),
('aaaaaaaa-aaaa-4aaa-9aaa-000000000010', 10, 503, 26, 50, 76, 101, 126, 151, 177, 201, 227, 252, 277, 302, datetime('now'), datetime('now')),
('aaaaaaaa-aaaa-4aaa-9aaa-000000000011', 11, 548, 28, 55, 83, 110, 138, 164, 192, 219, 247, 274, 302, 329, datetime('now'), datetime('now')),
('aaaaaaaa-aaaa-4aaa-9aaa-000000000012', 12, 587, 30, 59, 89, 117, 147, 176, 206, 235, 265, 294, 323, 352, datetime('now'), datetime('now')),
('aaaaaaaa-aaaa-4aaa-9aaa-000000000013', 13, 628, 32, 63, 95, 126, 158, 188, 220, 251, 283, 314, 346, 377, datetime('now'), datetime('now')),
('aaaaaaaa-aaaa-4aaa-9aaa-000000000014', 14, 671, 34, 67, 101, 134, 168, 201, 235, 268, 302, 336, 370, 403, datetime('now'), datetime('now')),
('aaaaaaaa-aaaa-4aaa-9aaa-000000000015', 15, 716, 36, 72, 108, 143, 180, 215, 251, 286, 323, 358, 394, 430, datetime('now'), datetime('now')),
('aaaaaaaa-aaaa-4aaa-9aaa-000000000016', 16, 763, 39, 76, 115, 153, 191, 229, 268, 301, 344, 382, 420, 458, datetime('now'), datetime('now')),
('aaaaaaaa-aaaa-4aaa-9aaa-000000000017', 17, 812, 41, 81, 122, 162, 204, 244, 285, 325, 366, 406, 447, 487, datetime('now'), datetime('now'));

INSERT OR IGNORE INTO ref_grade (id, code, name_ar, name_fr, created_at, updated_at) VALUES
('bbbbbbbb-bbbb-4bbb-8bbb-000000000001', 'G01', 'عون عامل', 'Agent Opérateur', datetime('now'), datetime('now')),
('bbbbbbbb-bbbb-4bbb-8bbb-000000000002', 'G02', 'عون إستغلال', 'Agent d''Exploitation', datetime('now'), datetime('now')),
('bbbbbbbb-bbbb-4bbb-8bbb-000000000003', 'G03', 'مساعد تقني متخصص', 'Assistant Technique Spécialisé', datetime('now'), datetime('now')),
('bbbbbbbb-bbbb-4bbb-8bbb-000000000004', 'G04', 'مساعد تقني متخصص رئيسي', 'Assistant Technique Spécialisé Principal', datetime('now'), datetime('now')),
('bbbbbbbb-bbbb-4bbb-8bbb-000000000005', 'G05', 'مفتش تقني متخصص', 'Inspecteur Technique Spécialisé', datetime('now'), datetime('now')),
('bbbbbbbb-bbbb-4bbb-8bbb-000000000006', 'G06', 'مفتش تقني متخصص رئيسي', 'Inspecteur Technique Spécialisé Principal', datetime('now'), datetime('now')),
('bbbbbbbb-bbbb-4bbb-8bbb-000000000007', 'G07', 'سائق سيارة من المستوى الأول', 'Chauffeur de première classe', datetime('now'), datetime('now')),
('bbbbbbbb-bbbb-4bbb-8bbb-000000000008', 'G08', 'عامل مهني من المستوى الأول 5 سا', NULL, datetime('now'), datetime('now')),
('bbbbbbbb-bbbb-4bbb-8bbb-000000000009', 'G09', 'عامل مهني من المستوى الأول 8 سا', 'Agent opérateur de niveau 1', datetime('now'), datetime('now')),
('bbbbbbbb-bbbb-4bbb-8bbb-000000000010', 'G10', 'حارس', 'Gardien', datetime('now'), datetime('now')),
('bbbbbbbb-bbbb-4bbb-8bbb-000000000011', 'G11', 'عون مكتب', 'Agent du bureau', datetime('now'), datetime('now')),
('bbbbbbbb-bbbb-4bbb-8bbb-000000000012', 'G12', 'عون حفظ البيانات', 'Agent de saisie', datetime('now'), datetime('now')),
('bbbbbbbb-bbbb-4bbb-8bbb-000000000013', 'G13', 'عون إدارة', 'Agent d’administration', datetime('now'), datetime('now')),
('bbbbbbbb-bbbb-4bbb-8bbb-000000000014', 'G14', 'محاسب إداري', 'Comptable administratif', datetime('now'), datetime('now')),
('bbbbbbbb-bbbb-4bbb-8bbb-000000000015', 'G15', 'ملحق رئيسي للإدارة', 'Attaché Principal d''administration', datetime('now'), datetime('now')),
('bbbbbbbb-bbbb-4bbb-8bbb-000000000016', 'G16', 'تقني سام في الإعلام الألي', 'Technicien en Informatique', datetime('now'), datetime('now')),
('bbbbbbbb-bbbb-4bbb-8bbb-000000000017', 'G17', 'مهندس دولة في الإعلام الآلي', 'Ingénieur d’état en Informatique', datetime('now'), datetime('now')),
('bbbbbbbb-bbbb-4bbb-8bbb-000000000018', 'G18', 'متصرف', 'Administrateur', datetime('now'), datetime('now')),
('bbbbbbbb-bbbb-4bbb-8bbb-000000000019', 'G19', 'متصرف رئيسي', 'Administrateur Principal', datetime('now'), datetime('now')),
('bbbbbbbb-bbbb-4bbb-8bbb-000000000020', 'G20', 'رئيس مصلحة', 'Chef de Service', datetime('now'), datetime('now')),
('bbbbbbbb-bbbb-4bbb-8bbb-000000000021', 'G21', 'مسؤول الشبكات و أنظمة الإعلام من المستوى 1', 'Responsable des réseaux et systèmes d''informatiques de niveau 1', datetime('now'), datetime('now')),
('bbbbbbbb-bbbb-4bbb-8bbb-000000000022', 'G22', 'مسؤول الشبكات و أنظمة الإعلام من المستوى 2', 'Responsable des réseaux et systèmes d''informatiques de niveau 2', datetime('now'), datetime('now')),
('bbbbbbbb-bbbb-4bbb-8bbb-000000000023', 'G23', 'رئيس المجموعة التقنية', 'Chef d''Equipe Technique', datetime('now'), datetime('now')),
('bbbbbbbb-bbbb-4bbb-8bbb-000000000024', 'G24', 'رئيس فرقة', 'Chef de Brigade', datetime('now'), datetime('now')),
('bbbbbbbb-bbbb-4bbb-8bbb-000000000025', 'G25', 'مصلحة الإدارة و الإمداد', 'Service de l’administration et de logistique', datetime('now'), datetime('now')),
('bbbbbbbb-bbbb-4bbb-8bbb-000000000026', 'G26', 'مصلحة الصيانة', 'Service de Maintenance', datetime('now'), datetime('now')),
('bbbbbbbb-bbbb-4bbb-8bbb-000000000027', 'G27', 'مصلحة الإعلام الآلي', 'Service Informatique', datetime('now'), datetime('now')),
('bbbbbbbb-bbbb-4bbb-8bbb-000000000028', 'G28', 'مصلحة الإستغلال', 'Service de l’exploitation', datetime('now'), datetime('now')),
('bbbbbbbb-bbbb-4bbb-8bbb-000000000029', 'G29', 'كاتب', 'Secrétaire', datetime('now'), datetime('now')),
('bbbbbbbb-bbbb-4bbb-8bbb-000000000030', 'G30', 'كاتب مديرية', 'Secrétaire de Direction', datetime('now'), datetime('now')),
('bbbbbbbb-bbbb-4bbb-8bbb-000000000031', 'G31', 'كاتب مديرية رئيسي', 'Secrétaire Principale de Direction', datetime('now'), datetime('now')),
('bbbbbbbb-bbbb-4bbb-8bbb-000000000032', 'G32', 'مساعد محاسب إداري', NULL, datetime('now'), datetime('now')),
('bbbbbbbb-bbbb-4bbb-8bbb-000000000033', 'G33', 'محاسب إداري رئيسي', NULL, datetime('now'), datetime('now')),
('bbbbbbbb-bbbb-4bbb-8bbb-000000000034', 'G34', 'عون إدارة رئيسي', NULL, datetime('now'), datetime('now')),
('bbbbbbbb-bbbb-4bbb-8bbb-000000000035', 'G35', 'ملحق إدارة', NULL, datetime('now'), datetime('now')),
('bbbbbbbb-bbbb-4bbb-8bbb-000000000036', 'G36', 'متصرف محلل', NULL, datetime('now'), datetime('now'));

UPDATE ref_bank SET legacy_code = '2', abr_ar = 'ب ت م' WHERE code = 'BDL' AND (legacy_code IS NULL OR legacy_code = '');
UPDATE ref_bank SET legacy_code = '3', abr_ar = 'ب و ج' WHERE code = 'BNA' AND (legacy_code IS NULL OR legacy_code = '');
UPDATE ref_bank SET legacy_code = '4', abr_ar = 'ب خ ج' WHERE code = 'BEA' AND (legacy_code IS NULL OR legacy_code = '');
UPDATE ref_bank SET legacy_code = '7', abr_ar = 'ص ت إ' WHERE code = 'CNEP' AND (legacy_code IS NULL OR legacy_code = '');
UPDATE ref_bank SET legacy_code = '10', abr_ar = 'ح ب ج' WHERE code = 'CCP' AND (legacy_code IS NULL OR legacy_code = '');

INSERT OR IGNORE INTO ref_payment_method (id, code, name_ar, name_fr, legacy_ar_abbr, is_bank_transfer, created_at, updated_at) VALUES
('77777777-7777-4777-8777-777777777711', 'CPA', 'القرض الشعبي الجزائري', 'CPA', 'ق ش ج', 1, datetime('now'), datetime('now')),
('77777777-7777-4777-8777-777777777712', 'BADR', 'بنك الفلاحة والتنمية الريفية', 'BADR', 'ب ف ت ر', 1, datetime('now'), datetime('now')),
('77777777-7777-4777-8777-777777777713', 'TRUST', 'ترست بنك', 'Trust Bank', 'ترست بنك', 1, datetime('now'), datetime('now')),
('77777777-7777-4777-8777-777777777714', 'SG', 'سوسيتي جنرال الجزائر', 'Société Générale', 'س ج ج', 1, datetime('now'), datetime('now')),
('77777777-7777-4777-8777-777777777715', 'AGB', 'بنك الخليج الجزائر', 'AGB', 'بنك الخليج', 1, datetime('now'), datetime('now')),
('77777777-7777-4777-8777-777777777716', 'TRESOR', 'الخزينة', 'Trésor', 'خزينة', 0, datetime('now'), datetime('now'));

INSERT OR IGNORE INTO ref_bank (id, code, abr_ar, abr_fr, default_account, payment_method_id, legacy_code, created_at, updated_at) VALUES
('88888888-8888-4888-8888-888888888811', 'CPA', 'ق ش ج', 'CPA', NULL, '77777777-7777-4777-8777-777777777711', '1', datetime('now'), datetime('now')),
('88888888-8888-4888-8888-888888888812', 'BADR', 'ب ف ت ر', 'BADR', NULL, '77777777-7777-4777-8777-777777777712', '5', datetime('now'), datetime('now')),
('88888888-8888-4888-8888-888888888813', 'TRUST', 'ترست بنك', 'TRUST', NULL, '77777777-7777-4777-8777-777777777713', '6', datetime('now'), datetime('now')),
('88888888-8888-4888-8888-888888888814', 'SG', 'س ج ج', 'SG', NULL, '77777777-7777-4777-8777-777777777714', '8', datetime('now'), datetime('now')),
('88888888-8888-4888-8888-888888888815', 'AGB', 'بنك الخليج', 'AGB', NULL, '77777777-7777-4777-8777-777777777715', '9', datetime('now'), datetime('now')),
('88888888-8888-4888-8888-888888888816', 'TRESOR', 'خزينة', 'TRESOR', NULL, '77777777-7777-4777-8777-777777777716', '11', datetime('now'), datetime('now'));

INSERT OR IGNORE INTO ref_service (id, name_ar, name_fr, created_at, updated_at) VALUES
('cccccccc-cccc-4ccc-8ccc-000000000001', 'Service de maintenance', 'Service de maintenance', datetime('now'), datetime('now')),
('cccccccc-cccc-4ccc-8ccc-000000000002', 'Service de l''administration et de fourniture', 'Service de l''administration et de fourniture', datetime('now'), datetime('now')),
('cccccccc-cccc-4ccc-8ccc-000000000003', 'Service informatique', 'Service informatique', datetime('now'), datetime('now')),
('cccccccc-cccc-4ccc-8ccc-000000000004', 'Service d''exploitation', 'Service d''exploitation', datetime('now'), datetime('now'));

INSERT OR IGNORE INTO ref_post (id, name_ar, name_fr, category_no, filiere_code, legacy_id, created_at, updated_at) VALUES
('dddddddd-dddd-4ddd-8ddd-000000000001', 'عون عامل', NULL, 6, 'technique', 1, datetime('now'), datetime('now')),
('dddddddd-dddd-4ddd-8ddd-000000000002', 'عون إستغلال', NULL, 8, 'technique', 2, datetime('now'), datetime('now')),
('dddddddd-dddd-4ddd-8ddd-000000000003', 'مساعد تقني متخصص', NULL, 10, 'technique', 3, datetime('now'), datetime('now')),
('dddddddd-dddd-4ddd-8ddd-000000000004', 'مساعد تقني متخصص رئيسي', NULL, 12, 'technique', 4, datetime('now'), datetime('now')),
('dddddddd-dddd-4ddd-8ddd-000000000005', 'مفتش تقني متخصص', NULL, 14, 'technique', 5, datetime('now'), datetime('now')),
('dddddddd-dddd-4ddd-8ddd-000000000006', 'مفتش تقني متخصص رئيسي', NULL, 15, 'technique', 6, datetime('now'), datetime('now')),
('dddddddd-dddd-4ddd-8ddd-000000000007', 'سائق سيارة من المستوى الأول', NULL, 2, 'administratif', 7, datetime('now'), datetime('now')),
('dddddddd-dddd-4ddd-8ddd-000000000008', 'عامل مهني من المستوى الأول 5 سا', NULL, 1, 'administratif', 8, datetime('now'), datetime('now')),
('dddddddd-dddd-4ddd-8ddd-000000000009', 'عامل مهني من المستوى الأول 8 سا', NULL, 1, 'administratif', 9, datetime('now'), datetime('now')),
('dddddddd-dddd-4ddd-8ddd-000000000010', 'حارس', NULL, 1, 'administratif', 10, datetime('now'), datetime('now')),
('dddddddd-dddd-4ddd-8ddd-000000000011', 'عون مكتب', NULL, 5, 'administratif', 11, datetime('now'), datetime('now')),
('dddddddd-dddd-4ddd-8ddd-000000000012', 'عون حفظ البيانات', NULL, 5, 'administratif', 12, datetime('now'), datetime('now')),
('dddddddd-dddd-4ddd-8ddd-000000000013', 'عون إدارة', NULL, 7, 'administratif', 13, datetime('now'), datetime('now')),
('dddddddd-dddd-4ddd-8ddd-000000000014', 'محاسب إداري', NULL, 8, 'administratif', 14, datetime('now'), datetime('now')),
('dddddddd-dddd-4ddd-8ddd-000000000015', 'ملحق رئيسي للإدارة', NULL, 10, 'administratif', 15, datetime('now'), datetime('now')),
('dddddddd-dddd-4ddd-8ddd-000000000016', 'تقني سام في الإعلام الألي', NULL, 10, 'administratif', 16, datetime('now'), datetime('now')),
('dddddddd-dddd-4ddd-8ddd-000000000017', 'متصرف', NULL, 12, 'administratif', 17, datetime('now'), datetime('now')),
('dddddddd-dddd-4ddd-8ddd-000000000018', 'متصرف محلل', NULL, 13, 'administratif', 18, datetime('now'), datetime('now')),
('dddddddd-dddd-4ddd-8ddd-000000000019', 'مهندس دولة في الإعلام الآلي', NULL, 13, 'administratif', 19, datetime('now'), datetime('now')),
('dddddddd-dddd-4ddd-8ddd-000000000020', 'متصرف رئيسي', NULL, 14, 'administratif', 20, datetime('now'), datetime('now')),
('dddddddd-dddd-4ddd-8ddd-000000000021', 'كاتب', NULL, 6, 'administratif', 21, datetime('now'), datetime('now')),
('dddddddd-dddd-4ddd-8ddd-000000000022', 'كاتب مديرية', NULL, 8, 'administratif', 22, datetime('now'), datetime('now')),
('dddddddd-dddd-4ddd-8ddd-000000000023', 'كاتب مديرية رئيسي', NULL, 10, 'administratif', 23, datetime('now'), datetime('now')),
('dddddddd-dddd-4ddd-8ddd-000000000024', 'مساعد محاسب إداري', NULL, 5, 'administratif', 24, datetime('now'), datetime('now')),
('dddddddd-dddd-4ddd-8ddd-000000000025', 'محاسب إداري رئيسي', NULL, 10, 'administratif', 25, datetime('now'), datetime('now')),
('dddddddd-dddd-4ddd-8ddd-000000000026', 'عون إدارة رئيسي', NULL, 8, 'administratif', 26, datetime('now'), datetime('now')),
('dddddddd-dddd-4ddd-8ddd-000000000027', 'ملحق إدارة', NULL, 9, 'administratif', 27, datetime('now'), datetime('now')),
('dddddddd-dddd-4ddd-8ddd-000000000028', 'متصرف مستشار', NULL, 16, 'administratif', 28, datetime('now'), datetime('now')),
('dddddddd-dddd-4ddd-8ddd-000000000029', 'مفتش تقني متخصص رئيس', NULL, 16, 'technique', 29, datetime('now'), datetime('now'));

INSERT OR IGNORE INTO ref_poste_superieur (id, name_ar, points, scale_code, legacy_id, created_at, updated_at) VALUES
('eeeeeeee-eeee-4eee-8eee-000000000001', 'رئيس مصلحة', 215, 'current', 1, datetime('now'), datetime('now')),
('eeeeeeee-eeee-4eee-8eee-000000000002', 'مسؤول الشبكات و أنظمة الإعلام من المستوى 1', 215, 'current', 2, datetime('now'), datetime('now')),
('eeeeeeee-eeee-4eee-8eee-000000000003', 'رئيس المجموعة التقنية', 215, 'current', 3, datetime('now'), datetime('now')),
('eeeeeeee-eeee-4eee-8eee-000000000004', 'مسؤول الشبكات و أنظمة الإعلام من المستوى 2', 165, 'current', 4, datetime('now'), datetime('now')),
('eeeeeeee-eeee-4eee-8eee-000000000005', 'رئيس فرقة', 75, 'current', 5, datetime('now'), datetime('now')),
('eeeeeeee-eeee-4eee-9eee-000000000001', 'رئيس مصلحة', 285, 'ancienne', 1, datetime('now'), datetime('now')),
('eeeeeeee-eeee-4eee-9eee-000000000002', 'مسؤول الشبكات و أنظمة الإعلام من المستوى 1', 285, 'ancienne', 2, datetime('now'), datetime('now')),
('eeeeeeee-eeee-4eee-9eee-000000000003', 'رئيس المجموعة التقنية', 285, 'ancienne', 3, datetime('now'), datetime('now')),
('eeeeeeee-eeee-4eee-9eee-000000000004', 'مسؤول الشبكات و أنظمة الإعلام من المستوى 2', 235, 'ancienne', 4, datetime('now'), datetime('now')),
('eeeeeeee-eeee-4eee-9eee-000000000005', 'رئيس فرقة', 145, 'ancienne', 5, datetime('now'), datetime('now'));

INSERT OR IGNORE INTO app_settings (id, key, value_plain, created_at, updated_at) VALUES
('99999999-9999-4999-8999-999999999910', 'seeds_paie_new_version', '003', datetime('now'), datetime('now'));
