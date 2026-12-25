-- Strip Arabic tatweel (ـ) from ref_grade.name_ar and normalize common hamza typos.
UPDATE ref_grade
   SET name_ar = TRIM(REPLACE(name_ar, 'ـ', '')),
       updated_at = datetime('now'),
       is_synced = 0
 WHERE is_deleted = 0
   AND name_ar LIKE '%ـ%';

UPDATE ref_grade
   SET name_ar = 'محاسب إداري',
       updated_at = datetime('now'),
       is_synced = 0
 WHERE is_deleted = 0
   AND TRIM(name_ar) = 'محاسب اداري';

UPDATE ref_grade
   SET name_ar = 'تقني سامي في الإعلام الآلي',
       updated_at = datetime('now'),
       is_synced = 0
 WHERE is_deleted = 0
   AND TRIM(name_ar) IN ('تقني سامي في الأعلام آلي', 'تقني سامي في الإعلام ألي');
