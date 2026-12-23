-- 027_bank_sort_order.sql — Explicit display order for banks in payroll reports (T1, R1, R4, bank-grouped reports).
ALTER TABLE ref_bank ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0;
