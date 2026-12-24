-- 029_fix_category_17_scale.sql — Category 17 was seeded from paie_new as 887 (lower than
-- category 16 = 913). Official grid: old index 762 + 200 = 962; échelon n = round(962 × 5% × n).
UPDATE ref_category_scale
SET base_index = 962,
    e1 = 48, e2 = 96, e3 = 144, e4 = 192, e5 = 241, e6 = 289,
    e7 = 337, e8 = 385, e9 = 433, e10 = 481, e11 = 529, e12 = 577,
    updated_at = datetime('now'),
    is_synced = 0
WHERE category_no = 17 AND base_index = 887 AND is_deleted = 0;

-- Live career only: the confirmed payroll snapshot keeps the old values until the
-- accountant confirms the change in «التعديلات المعلّقة».
UPDATE employee_career
SET base_index = 962,
    echelon_index = CASE echelon
      WHEN 1 THEN 48 WHEN 2 THEN 96 WHEN 3 THEN 144 WHEN 4 THEN 192
      WHEN 5 THEN 241 WHEN 6 THEN 289 WHEN 7 THEN 337 WHEN 8 THEN 385
      WHEN 9 THEN 433 WHEN 10 THEN 481 WHEN 11 THEN 529 WHEN 12 THEN 577
      ELSE 0 END,
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
    is_synced = 0
WHERE category_no = 17 AND base_index = 887 AND is_deleted = 0;
