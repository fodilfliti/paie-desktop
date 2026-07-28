-- Migration 002: statutory + payment seeds
-- valeur du point = 45 DA, payment methods from paie_new Delphi map

PRAGMA foreign_keys = ON;

INSERT OR IGNORE INTO schema_migrations (version, name, applied_at)
VALUES (1, '001_init_schema', datetime('now'));

INSERT OR IGNORE INTO schema_migrations (version, name, applied_at)
VALUES (2, '002_seed_statutory_payment', datetime('now'));

INSERT OR IGNORE INTO roles (id, code, name_ar, name_fr, created_at, updated_at) VALUES
('11111111-1111-4111-8111-111111111101', 'admin', 'مسؤول النظام', 'Administrateur', datetime('now'), datetime('now')),
('11111111-1111-4111-8111-111111111102', 'accountant', 'محاسب', 'Comptable', datetime('now'), datetime('now')),
('11111111-1111-4111-8111-111111111103', 'personnel', 'مصلحة الموظفين', 'Personnel / RH', datetime('now'), datetime('now'));

INSERT OR IGNORE INTO ref_point_value (id, value_da, effective_from, effective_to, created_at, updated_at) VALUES
('22222222-2222-4222-8222-222222222201', 45.0, '2007-09-29', NULL, datetime('now'), datetime('now'));

INSERT OR IGNORE INTO ref_ss_rate (id, employee_rate, employer_rate, effective_from, effective_to, created_at, updated_at) VALUES
('22222222-2222-4222-8222-222222222210', 0.09, NULL, '2000-01-01', NULL, datetime('now'), datetime('now'));

INSERT OR IGNORE INTO ref_payroll_constant (id, key, value_real, unit, created_at, updated_at) VALUES
('22222222-2222-4222-8222-222222222221', 'family_allowance_per_child', 300.0, 'DA', datetime('now'), datetime('now')),
('22222222-2222-4222-8222-222222222222', 'salaire_unique_sans_enfant', 5.5, 'DA', datetime('now'), datetime('now')),
('22222222-2222-4222-8222-222222222223', 'salaire_unique_avec_enfants', 800.0, 'DA', datetime('now'), datetime('now')),
('22222222-2222-4222-8222-222222222224', 'majoration_per_child_over_10', 11.25, 'DA', datetime('now'), datetime('now')),
('22222222-2222-4222-8222-222222222225', 'majoration_max_children', 3.0, 'count', datetime('now'), datetime('now'));

INSERT OR IGNORE INTO ref_irg_band (id, version_code, annual_from, annual_to, rate, sort_order, created_at, updated_at) VALUES
('33333333-3333-4333-8333-333333333301', 'IRG_2022', 0, 240000, 0.00, 1, datetime('now'), datetime('now')),
('33333333-3333-4333-8333-333333333302', 'IRG_2022', 240000, 480000, 0.23, 2, datetime('now'), datetime('now')),
('33333333-3333-4333-8333-333333333303', 'IRG_2022', 480000, 960000, 0.27, 3, datetime('now'), datetime('now')),
('33333333-3333-4333-8333-333333333304', 'IRG_2022', 960000, 1920000, 0.30, 4, datetime('now'), datetime('now')),
('33333333-3333-4333-8333-333333333305', 'IRG_2022', 1920000, 3840000, 0.33, 5, datetime('now'), datetime('now')),
('33333333-3333-4333-8333-333333333306', 'IRG_2022', 3840000, NULL, 0.35, 6, datetime('now'), datetime('now'));

INSERT OR IGNORE INTO ref_irg_rule (id, version_code, key, value_real, value_text, created_at, updated_at) VALUES
('33333333-3333-4333-8333-333333333311', 'IRG_2022', 'exempt_annual_upto', 360000, NULL, datetime('now'), datetime('now')),
('33333333-3333-4333-8333-333333333312', 'IRG_2022', 'exempt_monthly_gross_upto', 30000, NULL, datetime('now'), datetime('now')),
('33333333-3333-4333-8333-333333333313', 'IRG_2022', 'abat_40_rate', 0.40, NULL, datetime('now'), datetime('now')),
('33333333-3333-4333-8333-333333333314', 'IRG_2022', 'abat_40_min', 1000, NULL, datetime('now'), datetime('now')),
('33333333-3333-4333-8333-333333333315', 'IRG_2022', 'abat_40_max', 1500, NULL, datetime('now'), datetime('now')),
('33333333-3333-4333-8333-333333333316', 'IRG_2022', 'special_band_normal_from', 30000, NULL, datetime('now'), datetime('now')),
('33333333-3333-4333-8333-333333333317', 'IRG_2022', 'special_band_normal_to', 35000, NULL, datetime('now'), datetime('now')),
('33333333-3333-4333-8333-333333333318', 'IRG_2022', 'special_band_handicape_to', 42500, NULL, datetime('now'), datetime('now')),
('33333333-3333-4333-8333-333333333319', 'IRG_2022', 'special_formula_normal', NULL, '(IRG-Abat40)*(137/51)-(27925/8)', datetime('now'), datetime('now')),
('33333333-3333-4333-8333-333333333320', 'IRG_2022', 'special_formula_handicape', NULL, '(IRG-Abat40)*(93/61)-(81213/41)', datetime('now'), datetime('now'));

INSERT OR IGNORE INTO ref_corps_filiere (id, code, name_ar, name_fr, created_at, updated_at) VALUES
('44444444-4444-4444-8444-444444444401', 'administratif', 'سلك إداري', 'Corps administratif', datetime('now'), datetime('now')),
('44444444-4444-4444-8444-444444444402', 'technique', 'سلك تقني', 'Corps technique', datetime('now'), datetime('now')),
('44444444-4444-4444-8444-444444444403', 'contractuel', 'متعاقدون', 'Contractuels', datetime('now'), datetime('now'));

INSERT OR IGNORE INTO ref_allowance_type (id, code, name_ar, name_fr, is_taxable, is_ss_base, created_at, updated_at) VALUES
('55555555-5555-4555-8555-555555555501', 'ISAA', 'منحة دعم نشاطات الإدارة', 'Indemnité de soutien aux activités admin.', 1, 1, datetime('now'), datetime('now')),
('55555555-5555-4555-8555-555555555502', 'IRA', 'تعويض المرتبط بالنشاط', 'Indemnité de rémunération / engagement', 1, 1, datetime('now'), datetime('now')),
('55555555-5555-4555-8555-555555555503', 'NUISANCE', 'تعويض الإزعاج', 'Indemnité de nuisance', 1, 1, datetime('now'), datetime('now')),
('55555555-5555-4555-8555-555555555504', 'IFS', 'تعويض الخدمات المشتركة', 'Indemnité des services / forfaitaire', 1, 1, datetime('now'), datetime('now')),
('55555555-5555-4555-8555-555555555505', 'IFC', 'تعويض جزافي تعويضي', 'Indemnité forfaitaire de compensation', 1, 1, datetime('now'), datetime('now')),
('55555555-5555-4555-8555-555555555506', 'POSTE', 'منحة المنصب', 'Prime de poste', 1, 1, datetime('now'), datetime('now')),
('55555555-5555-4555-8555-555555555507', 'AF', 'المنح العائلية', 'Allocations familiales', 0, 0, datetime('now'), datetime('now')),
('55555555-5555-4555-8555-555555555508', 'SU', 'الأجر الوحيد', 'Salaire unique', 0, 0, datetime('now'), datetime('now')),
('55555555-5555-4555-8555-555555555509', 'MAJORATION', 'منحة الأطفال فوق 10', 'Majoration enfants > 10 ans', 0, 0, datetime('now'), datetime('now')),
('55555555-5555-4555-8555-555555555510', 'RENDEMENT', 'منحة المردودية', 'Prime de rendement', 1, 1, datetime('now'), datetime('now'));

INSERT OR IGNORE INTO ref_allowance_rule (id, allowance_type_id, filiere_code, category_min, category_max, rate, flat_amount, formula_key, effective_from, created_at, updated_at) VALUES
('66666666-6666-4666-8666-666666666601', '55555555-5555-4555-8555-555555555501', 'administratif', NULL, NULL, 0.10, NULL, 'pct_of_sp', '2007-01-01', datetime('now'), datetime('now')),
('66666666-6666-4666-8666-666666666602', '55555555-5555-4555-8555-555555555504', 'administratif', NULL, 10, 0.25, NULL, 'pct_of_sp', '2007-01-01', datetime('now'), datetime('now')),
('66666666-6666-4666-8666-666666666603', '55555555-5555-4555-8555-555555555504', 'administratif', 11, NULL, 0.40, NULL, 'pct_of_sp', '2007-01-01', datetime('now'), datetime('now')),
('66666666-6666-4666-8666-666666666604', '55555555-5555-4555-8555-555555555502', 'technique', NULL, NULL, 0.20, NULL, 'pct_of_sp', '2007-01-01', datetime('now'), datetime('now')),
('66666666-6666-4666-8666-666666666605', '55555555-5555-4555-8555-555555555503', 'technique', NULL, NULL, 0.20, NULL, 'pct_of_sp', '2007-01-01', datetime('now'), datetime('now')),
('66666666-6666-4666-8666-666666666606', '55555555-5555-4555-8555-555555555504', 'technique', NULL, 10, 0.30, NULL, 'pct_of_sp', '2007-01-01', datetime('now'), datetime('now')),
('66666666-6666-4666-8666-666666666607', '55555555-5555-4555-8555-555555555504', 'technique', 11, NULL, 0.40, NULL, 'pct_of_sp', '2007-01-01', datetime('now'), datetime('now'));

INSERT OR IGNORE INTO ref_allowance_rule (id, allowance_type_id, filiere_code, category_min, category_max, rate, flat_amount, formula_key, effective_from, created_at, updated_at) VALUES
('66666666-6666-4666-8666-666666666611', '55555555-5555-4555-8555-555555555505', NULL, 1, 1, NULL, 7700, 'flat', '2020-01-01', datetime('now'), datetime('now')),
('66666666-6666-4666-8666-666666666612', '55555555-5555-4555-8555-555555555505', NULL, 2, 2, NULL, 7400, 'flat', '2020-01-01', datetime('now'), datetime('now')),
('66666666-6666-4666-8666-666666666613', '55555555-5555-4555-8555-555555555505', NULL, 3, 3, NULL, 6900, 'flat', '2020-01-01', datetime('now'), datetime('now')),
('66666666-6666-4666-8666-666666666614', '55555555-5555-4555-8555-555555555505', NULL, 4, 4, NULL, 6400, 'flat', '2020-01-01', datetime('now'), datetime('now')),
('66666666-6666-4666-8666-666666666615', '55555555-5555-4555-8555-555555555505', NULL, 5, 5, NULL, 5700, 'flat', '2020-01-01', datetime('now'), datetime('now')),
('66666666-6666-4666-8666-666666666616', '55555555-5555-4555-8555-555555555505', NULL, 6, 6, NULL, 5000, 'flat', '2020-01-01', datetime('now'), datetime('now')),
('66666666-6666-4666-8666-666666666617', '55555555-5555-4555-8555-555555555505', NULL, 7, 8, NULL, 3800, 'flat', '2020-01-01', datetime('now'), datetime('now')),
('66666666-6666-4666-8666-666666666618', '55555555-5555-4555-8555-555555555505', NULL, 9, 10, NULL, 3100, 'flat', '2020-01-01', datetime('now'), datetime('now')),
('66666666-6666-4666-8666-666666666619', '55555555-5555-4555-8555-555555555505', NULL, 11, NULL, NULL, 1500, 'flat', '2020-01-01', datetime('now'), datetime('now'));

INSERT OR IGNORE INTO ref_payment_method (id, code, name_ar, name_fr, legacy_ar_abbr, is_bank_transfer, created_at, updated_at) VALUES
('77777777-7777-4777-8777-777777777701', 'CCP', 'حساب بريدي جاري', 'CCP', 'ح ب ج', 1, datetime('now'), datetime('now')),
('77777777-7777-4777-8777-777777777702', 'BEA', 'بنك الجزائر الخارجي', 'BEA', 'ب خ ج', 1, datetime('now'), datetime('now')),
('77777777-7777-4777-8777-777777777703', 'BDL', 'بنك التنمية المحلية', 'BDL', 'ب ت م', 1, datetime('now'), datetime('now')),
('77777777-7777-4777-8777-777777777704', 'BNA', 'البنك الوطني الجزائري', 'BNA', 'ب و ج', 1, datetime('now'), datetime('now')),
('77777777-7777-4777-8777-777777777705', 'CNEP', 'الصندوق الوطني للتوفير والاحتياط', 'CNEP', 'ص و ت إ', 1, datetime('now'), datetime('now')),
('77777777-7777-4777-8777-777777777706', 'ORDER', 'أمر بالدفع', 'Ordre de paiement', NULL, 0, datetime('now'), datetime('now'));

INSERT OR IGNORE INTO ref_bank (id, code, abr_ar, abr_fr, default_account, payment_method_id, legacy_code, created_at, updated_at) VALUES
('88888888-8888-4888-8888-888888888801', 'CCP', 'ح ب ج', 'CCP', NULL, '77777777-7777-4777-8777-777777777701', NULL, datetime('now'), datetime('now')),
('88888888-8888-4888-8888-888888888802', 'BEA', 'ب خ ج', 'BEA', NULL, '77777777-7777-4777-8777-777777777702', NULL, datetime('now'), datetime('now')),
('88888888-8888-4888-8888-888888888803', 'BDL', 'ب ت م', 'BDL', NULL, '77777777-7777-4777-8777-777777777703', 'BDL', datetime('now'), datetime('now')),
('88888888-8888-4888-8888-888888888804', 'BNA', 'ب و ج', 'BNA', NULL, '77777777-7777-4777-8777-777777777704', NULL, datetime('now'), datetime('now')),
('88888888-8888-4888-8888-888888888805', 'CNEP', 'ص و ت إ', 'CNEP', NULL, '77777777-7777-4777-8777-777777777705', NULL, datetime('now'), datetime('now')),
('88888888-8888-4888-8888-888888888806', 'ORD', 'أمر بالدفع', 'ORD PAIEMENT', NULL, '77777777-7777-4777-8777-777777777706', '10', datetime('now'), datetime('now'));

INSERT OR IGNORE INTO app_settings (id, key, value_plain, created_at, updated_at) VALUES
('99999999-9999-4999-8999-999999999901', 'api_base_url', '', datetime('now'), datetime('now')),
('99999999-9999-4999-8999-999999999902', 'default_locale', 'ar', datetime('now'), datetime('now')),
('99999999-9999-4999-8999-999999999903', 'point_value_da', '45', datetime('now'), datetime('now'));
