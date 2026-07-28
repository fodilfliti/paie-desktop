Client DB layer. Schema/seeds live in `packages/shared/db/migrations`.

| Runtime | Backend |
|---------|---------|
| Tauri | `rusqlite` via Rust commands `db_exec` / `db_run` / `db_select`; DB key in OS keyring |
| Browser | in-memory sql.js (unencrypted) |

Optional at-rest SQLCipher: build Tauri with `--features sqlcipher` when Perl/OpenSSL are available on Windows.
