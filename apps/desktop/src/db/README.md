Client DB layer. Schema/seeds live in `packages/shared/db/migrations`.

| Runtime | Backend |
|---------|---------|
| Tauri | `rusqlite` via Rust commands `db_exec` / `db_run` / `db_select`; DB key in OS keyring |
| Browser | in-memory sql.js (unencrypted) |

Optional at-rest SQLCipher: build Tauri with `--no-default-features --features sqlcipher` when OpenSSL/Perl are available on Windows.

Backup/restore (Tauri): Admin settings → `db_backup` (`VACUUM INTO`) / `db_restore` (close + copy + reopen).

**Multi-PC:** the `.db` file does not include OS keyring secrets. Restoring on another PC requires the same E2EE master key (and SQLCipher DB key if that feature is enabled); otherwise `v1.` field amounts stay unreadable / the DB may not open.
