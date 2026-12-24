-- Monthly indemnité de régie (مسؤول الصندوق / Paie_old SP / VB_SP), chapter 12000.
ALTER TABLE employees ADD COLUMN regie_da REAL NOT NULL DEFAULT 0;
ALTER TABLE employee_payroll_snapshot ADD COLUMN regie_da REAL NOT NULL DEFAULT 0;
