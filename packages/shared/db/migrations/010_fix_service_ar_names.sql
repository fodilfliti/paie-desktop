-- Arabic service names from paie_new (u_login / u_rapport / t_grade G25–G28).
-- Legacy services.nom was FR-only; name_ar was incorrectly seeded with the same FR text.

UPDATE ref_service SET name_ar = 'مصلحة الصيانة', updated_at = datetime('now')
WHERE id = 'cccccccc-cccc-4ccc-8ccc-000000000001'
  AND (name_ar = name_fr OR name_ar = 'Service de maintenance');

UPDATE ref_service SET name_ar = 'مصلحة الإدارة و الإمداد', updated_at = datetime('now')
WHERE id = 'cccccccc-cccc-4ccc-8ccc-000000000002'
  AND (name_ar = name_fr OR name_ar LIKE 'Service de l%administration%');

UPDATE ref_service SET name_ar = 'مصلحة الإعلام الآلي', updated_at = datetime('now')
WHERE id = 'cccccccc-cccc-4ccc-8ccc-000000000003'
  AND (name_ar = name_fr OR name_ar = 'Service informatique');

UPDATE ref_service SET name_ar = 'مصلحة الإستغلال', updated_at = datetime('now')
WHERE id = 'cccccccc-cccc-4ccc-8ccc-000000000004'
  AND (name_ar = name_fr OR name_ar LIKE 'Service d%exploitation%');
