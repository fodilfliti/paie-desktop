-- Add is_hidden flag to ref_poste_superieur, fix inverted scale_code (285/235/145 = current; 215/165/75 = ancienne),
-- hide unused old rows by default, and collapse the duplicate 285-pt row for مسؤول الشبكات و أنظمة الإعلام من المستوى 1.

ALTER TABLE ref_poste_superieur ADD COLUMN is_hidden INTEGER NOT NULL DEFAULT 0;

-- Fix scale_code and default visibility
UPDATE ref_poste_superieur
   SET scale_code = 'current',
       is_hidden = 0,
       updated_at = datetime('now'),
       is_synced = 0
 WHERE is_deleted = 0
   AND points IN (285, 235, 145);

UPDATE ref_poste_superieur
   SET scale_code = 'ancienne',
       is_hidden = 1,
       updated_at = datetime('now'),
       is_synced = 0
 WHERE is_deleted = 0
   AND points IN (215, 165, 75);

-- Merge duplicate 285-pt rows with the same name_ar: keep the lowest id, repoint employee_career, soft-delete extras
UPDATE employee_career
   SET poste_superieur_id = (
         SELECT MIN(p2.id)
           FROM ref_poste_superieur p2
          WHERE p2.is_deleted = 0
            AND TRIM(p2.name_ar) = (SELECT TRIM(p1.name_ar) FROM ref_poste_superieur p1 WHERE p1.id = employee_career.poste_superieur_id)
            AND p2.points = (SELECT p1.points FROM ref_poste_superieur p1 WHERE p1.id = employee_career.poste_superieur_id)
       ),
       updated_at = datetime('now'),
       is_synced = 0
 WHERE is_deleted = 0
   AND poste_superieur_id IS NOT NULL
   AND poste_superieur_id NOT IN (
         SELECT MIN(id)
           FROM ref_poste_superieur
          WHERE is_deleted = 0
          GROUP BY TRIM(name_ar), points
       );

UPDATE ref_poste_superieur
   SET is_deleted = 1,
       updated_at = datetime('now'),
       is_synced = 0
 WHERE is_deleted = 0
   AND id NOT IN (
         SELECT MIN(id)
           FROM ref_poste_superieur
          WHERE is_deleted = 0
          GROUP BY TRIM(name_ar), points
       );
