-- Wipe OjorDesk sync ciphertext (cPanel / Postgres). Schema kept.
-- After this, desktops must run first upload again.
TRUNCATE TABLE sync_media, sync_records;
