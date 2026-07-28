-- Migration 006: payslip month adjustments (jours / mutuelle / OS / الحسم)
ALTER TABLE payslips ADD COLUMN absence_days REAL NOT NULL DEFAULT 0;
ALTER TABLE payslips ADD COLUMN mutuelle_da REAL NOT NULL DEFAULT 0;
ALTER TABLE payslips ADD COLUMN oeuvre_social_da REAL NOT NULL DEFAULT 0;
ALTER TABLE payslips ADD COLUMN other_deduction_da REAL NOT NULL DEFAULT 0;
