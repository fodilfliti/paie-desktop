-- Migration 008: separate spouse vs children on dependents + marital clarity
PRAGMA foreign_keys = ON;

ALTER TABLE employee_dependents ADD COLUMN relation_type TEXT NOT NULL DEFAULT 'child';
-- spouse | child

ALTER TABLE employee_dependents ADD COLUMN is_unemployed INTEGER NOT NULL DEFAULT 0;
-- for spouse: عاطل(ة) → salaire unique eligibility
