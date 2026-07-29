-- Migration 013: attestation de travail yearly number on employees
-- Legacy: personnel.num_attestation + year_attestattion (u_employe.pas)
PRAGMA foreign_keys = ON;

ALTER TABLE employees ADD COLUMN attestation_no INTEGER;
ALTER TABLE employees ADD COLUMN attestation_year INTEGER;
