-- Portefeuille programme: default empty (was seeded as 005).
UPDATE app_settings
SET value_plain = '',
    updated_at = datetime('now'),
    is_synced = 0
WHERE key = 'tresor.program_portfolio'
  AND value_plain = '005'
  AND IFNULL(is_deleted, 0) = 0;
