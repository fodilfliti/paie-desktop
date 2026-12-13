-- Migration 021: اقتطاعات الشهرية — سنة سابقة (R1 dual columns)
-- Current year remains payslips.other_deduction_da (الحسم / سنة جارية).
ALTER TABLE payslips ADD COLUMN monthly_ded_prior_year_da REAL NOT NULL DEFAULT 0;
