-- Paradox grade 000 is named ****. No worker uses it; hide it from الرتبة.
UPDATE ref_grade
   SET is_deleted = 1,
       updated_at = datetime('now'),
       is_synced = 0
 WHERE is_deleted = 0
   AND TRIM(REPLACE(TRIM(IFNULL(name_ar, '')), '*', '')) = ''
   AND TRIM(IFNULL(name_ar, '')) <> ''
   AND id NOT IN (
     SELECT grade_id
       FROM employee_career
      WHERE grade_id IS NOT NULL
        AND IFNULL(is_deleted, 0) = 0
   );
