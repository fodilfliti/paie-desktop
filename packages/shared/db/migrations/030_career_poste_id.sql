-- 030_career_poste_id.sql — Several postes supérieurs share the same points, so the
-- points alone cannot tell which poste was chosen. Store the poste id next to the points.
-- Pay still uses poste_superieur_index; the id is for display / the dropdown.
ALTER TABLE employee_career ADD COLUMN poste_superieur_id TEXT;

-- Backfill only when the points match exactly one poste. Ambiguous rows stay NULL and keep
-- the points-based fallback. Same result on every PC, so rows are not re-marked for sync.
UPDATE employee_career
SET poste_superieur_id = (
  SELECT ps.id FROM ref_poste_superieur ps
  WHERE ps.is_deleted = 0 AND ps.points = employee_career.poste_superieur_index
)
WHERE poste_superieur_id IS NULL
  AND COALESCE(poste_superieur_index, 0) > 0
  AND (
    SELECT COUNT(*) FROM ref_poste_superieur ps
    WHERE ps.is_deleted = 0 AND ps.points = employee_career.poste_superieur_index
  ) = 1;
