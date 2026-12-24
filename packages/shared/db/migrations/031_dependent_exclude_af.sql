-- Allow excluding female / unset-gender children (e.g. married/working) from AF & majoration.
ALTER TABLE employee_dependents ADD COLUMN is_excluded_af INTEGER NOT NULL DEFAULT 0;
