-- Migration 024: Paradox Paie_old personnel fields (bddold personnel.DB)
PRAGMA foreign_keys = ON;

ALTER TABLE employees ADD COLUMN nomination_date TEXT;
ALTER TABLE employees ADD COLUMN exit_code TEXT;
ALTER TABLE employees ADD COLUMN budget_code TEXT;
ALTER TABLE employees ADD COLUMN fonction_code TEXT;
ALTER TABLE employees ADD COLUMN mutuelle_number TEXT;
ALTER TABLE employees ADD COLUMN mutuelle_code TEXT;
ALTER TABLE employees ADD COLUMN father_name TEXT;
ALTER TABLE employees ADD COLUMN mother_name TEXT;
ALTER TABLE employees ADD COLUMN name_ar_full TEXT;
ALTER TABLE employees ADD COLUMN cat_sec_origine TEXT;
ALTER TABLE employees ADD COLUMN aln_oc_fln TEXT;
ALTER TABLE employees ADD COLUMN f_v_chahid TEXT;

ALTER TABLE employee_career ADD COLUMN section TEXT;
