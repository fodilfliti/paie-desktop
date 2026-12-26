//! Encrypted SQLite (SQLCipher) + OS keyring for the local DB key.
//! Browser/dev path stays on sql.js (see apps/desktop client.ts).

use std::path::PathBuf;
use std::sync::Mutex;

use keyring::Entry;
use rusqlite::{params, params_from_iter, types::Value as SqlValue, Connection, OptionalExtension};
use serde::Serialize;
use serde_json::{Map, Value as JsonValue};
use tauri::{AppHandle, Manager, State};

const SERVICE: &str = "dz.wilaya.ojordesk";
const DB_KEY_ACCOUNT: &str = "db_master_key";
const E2EE_KEY_ACCOUNT: &str = "e2ee_master_key";
const DB_FILE: &str = "ojordesk.db";

pub struct DbState {
    conn: Mutex<Option<Connection>>,
}

impl Default for DbState {
    fn default() -> Self {
        Self {
            conn: Mutex::new(None),
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KeyringStatus {
    pub available: bool,
    pub db_key_present: bool,
    pub e2ee_key_present: bool,
    pub cipher_version: Option<String>,
    pub db_path: Option<String>,
    pub message: String,
}

fn entry(account: &str) -> Result<Entry, String> {
    Entry::new(SERVICE, account).map_err(|e| format!("keyring entry: {e}"))
}

fn generate_hex_key_32() -> Result<String, String> {
    let mut buf = [0u8; 32];
    getrandom::getrandom(&mut buf).map_err(|e| format!("getrandom: {e}"))?;
    Ok(buf.iter().map(|b| format!("{b:02x}")).collect())
}

/// Get existing password or create a new 32-byte hex secret in the OS keyring.
fn get_or_create_secret(account: &str) -> Result<(String, bool), String> {
    get_or_create_secret_with_preferred(account, None)
}

fn validate_hex_key_32(hex: &str) -> Option<String> {
    let clean = hex.trim().trim_start_matches("0x").trim_start_matches("0X");
    if clean.len() == 64 && clean.chars().all(|c| c.is_ascii_hexdigit()) {
        Some(clean.to_ascii_lowercase())
    } else {
        None
    }
}

/// Get existing secret or create one (optionally seeded from preferred 64-char hex).
fn get_or_create_secret_with_preferred(
    account: &str,
    preferred_hex: Option<&str>,
) -> Result<(String, bool), String> {
    let e = entry(account)?;
    match e.get_password() {
        Ok(p) if !p.trim().is_empty() => Ok((p.trim().to_string(), false)),
        _ => {
            let key = match preferred_hex.and_then(validate_hex_key_32) {
                Some(k) => k,
                None => generate_hex_key_32()?,
            };
            e.set_password(&key)
                .map_err(|e| format!("keyring set ({account}): {e}"))?;
            Ok((key, true))
        }
    }
}

fn peek_secret(account: &str) -> bool {
    entry(account)
        .ok()
        .and_then(|e| e.get_password().ok())
        .map(|p| !p.trim().is_empty())
        .unwrap_or(false)
}

fn db_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("app_data_dir: {e}"))?;
    std::fs::create_dir_all(&dir).map_err(|e| format!("create app data dir: {e}"))?;
    Ok(dir.join(DB_FILE))
}

/// Folder that holds the live DB (`%APPDATA%\dz.wilaya.ojordesk`).
#[tauri::command]
pub fn db_app_data_dir(app: AppHandle) -> Result<String, String> {
    let dest = db_path(&app)?;
    dest.parent()
        .map(|p| p.to_string_lossy().into_owned())
        .ok_or_else(|| "app data dir".into())
}

fn json_to_sql(v: &JsonValue) -> SqlValue {
    match v {
        JsonValue::Null => SqlValue::Null,
        JsonValue::Bool(b) => SqlValue::Integer(if *b { 1 } else { 0 }),
        JsonValue::Number(n) => {
            if let Some(i) = n.as_i64() {
                SqlValue::Integer(i)
            } else if let Some(f) = n.as_f64() {
                SqlValue::Real(f)
            } else {
                SqlValue::Text(n.to_string())
            }
        }
        JsonValue::String(s) => SqlValue::Text(s.clone()),
        other => SqlValue::Text(other.to_string()),
    }
}

fn sql_to_json(v: SqlValue) -> JsonValue {
    match v {
        SqlValue::Null => JsonValue::Null,
        SqlValue::Integer(i) => JsonValue::Number(i.into()),
        SqlValue::Real(f) => serde_json::Number::from_f64(f)
            .map(JsonValue::Number)
            .unwrap_or(JsonValue::Null),
        SqlValue::Text(s) => JsonValue::String(s),
        SqlValue::Blob(b) => JsonValue::String(format!("blob:{}", b.len())),
    }
}

fn open_connection(path: &PathBuf, key: &str) -> Result<Connection, String> {
    let conn = Connection::open(path).map_err(|e| format!("sqlite open: {e}"))?;
    // SQLCipher builds honor PRAGMA key. Plain bundled SQLite ignores/errors — continue.
    if let Err(e) = conn.pragma_update(None, "key", key) {
        eprintln!("[OjorDesk] PRAGMA key not applied (plain SQLite or wrong build): {e}");
    }
    conn.query_row("SELECT count(*) FROM sqlite_master", [], |r| r.get::<_, i64>(0))
        .map_err(|e| format!("DB open/verify failed: {e}"))?;
    let _ = conn.execute_batch("PRAGMA foreign_keys = ON;");
    Ok(conn)
}

fn with_conn<T>(
    state: &DbState,
    app: &AppHandle,
    f: impl FnOnce(&Connection) -> Result<T, String>,
) -> Result<T, String> {
    let mut guard = state
        .conn
        .lock()
        .map_err(|_| "DB lock poisoned".to_string())?;
    if guard.is_none() {
        let path = db_path(app)?;
        let (key, _) = get_or_create_secret(DB_KEY_ACCOUNT)?;
        let conn = open_connection(&path, &key)?;
        *guard = Some(conn);
    }
    let conn = guard.as_ref().ok_or_else(|| "DB not open".to_string())?;
    f(conn)
}

#[tauri::command]
pub fn keyring_status(app: AppHandle, state: State<'_, DbState>) -> KeyringStatus {
    let path = db_path(&app).ok();
    let e2ee_key_present = peek_secret(E2EE_KEY_ACCOUNT);

    // Ensure DB is open so we can read cipher_version when possible.
    let cipher_version = with_conn(&state, &app, |conn| {
        match conn.query_row("PRAGMA cipher_version", [], |r| r.get::<_, String>(0)) {
            Ok(v) if !v.trim().is_empty() => Ok(Some(v)),
            Ok(_) => Ok(None),
            Err(_) => Ok(None),
        }
    })
    .ok()
    .flatten();

    let _ = get_or_create_secret(DB_KEY_ACCOUNT);
    let db_key_present = peek_secret(DB_KEY_ACCOUNT);
    KeyringStatus {
        available: db_key_present,
        db_key_present,
        e2ee_key_present,
        cipher_version: cipher_version.clone(),
        db_path: path.map(|p| p.display().to_string()),
        message: if cipher_version.is_some() {
            "SQLCipher + keyring active".into()
        } else if db_key_present {
            "Keyring ready (DB key stored; build with --features sqlcipher for at-rest encryption)".into()
        } else {
            "Keyring unavailable".into()
        },
    }
}

/// Return E2EE master key hex. On first create, optional `preferredHex` (64 hex chars)
/// seeds the keyring so desktop matches `VITE_OJOR_E2EE_MASTER_KEY_HEX`.
#[tauri::command]
pub fn keyring_get_or_create_e2ee_key(preferred_hex: Option<String>) -> Result<String, String> {
    let preferred = preferred_hex.as_deref();
    let (key, _) = get_or_create_secret_with_preferred(E2EE_KEY_ACCOUNT, preferred)?;
    Ok(key)
}

#[tauri::command]
pub fn keyring_get_or_create_db_key() -> Result<String, String> {
    let (key, _) = get_or_create_secret(DB_KEY_ACCOUNT)?;
    Ok(key)
}

#[tauri::command]
pub fn db_exec(app: AppHandle, state: State<'_, DbState>, sql: String) -> Result<(), String> {
    with_conn(&state, &app, |conn| {
        conn.execute_batch(&sql)
            .map_err(|e| format!("exec: {e}"))?;
        Ok(())
    })
}

#[tauri::command]
pub fn db_run(
    app: AppHandle,
    state: State<'_, DbState>,
    sql: String,
    params: Vec<JsonValue>,
) -> Result<(), String> {
    with_conn(&state, &app, |conn| {
        let bind: Vec<SqlValue> = params.iter().map(json_to_sql).collect();
        conn.execute(&sql, params_from_iter(bind.iter()))
            .map_err(|e| format!("run: {e}"))?;
        Ok(())
    })
}

#[tauri::command]
pub fn db_select(
    app: AppHandle,
    state: State<'_, DbState>,
    sql: String,
    params: Vec<JsonValue>,
) -> Result<Vec<Map<String, JsonValue>>, String> {
    with_conn(&state, &app, |conn| {
        let bind: Vec<SqlValue> = params.iter().map(json_to_sql).collect();
        let mut stmt = conn
            .prepare(&sql)
            .map_err(|e| format!("prepare: {e}"))?;
        let names: Vec<String> = stmt.column_names().iter().map(|s| s.to_string()).collect();
        let mut rows = stmt
            .query(params_from_iter(bind.iter()))
            .map_err(|e| format!("query: {e}"))?;
        let mut out = Vec::new();
        while let Some(row) = rows.next().map_err(|e| format!("row: {e}"))? {
            let mut map = Map::new();
            for (i, name) in names.iter().enumerate() {
                let v: SqlValue = row.get(i).map_err(|e| format!("col {name}: {e}"))?;
                map.insert(name.clone(), sql_to_json(v));
            }
            out.push(map);
        }
        Ok(out)
    })
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupProbe {
    pub documents: Option<String>,
    pub drives: Vec<String>,
}

/// Suggest Documents + removable/data drives (D:/E:) for auto-backup UX.
#[tauri::command]
pub fn backup_probe_targets(app: AppHandle) -> Result<BackupProbe, String> {
    let documents = app
        .path()
        .document_dir()
        .ok()
        .map(|p| p.to_string_lossy().into_owned());
    let mut drives = Vec::new();
    for letter in ['D', 'E'] {
        let root = format!("{letter}:\\");
        if std::path::Path::new(&root).is_dir() {
            drives.push(root);
        }
    }
    Ok(BackupProbe { documents, drives })
}

fn is_year_folder_name(name: &str) -> bool {
    name.len() == 4 && name.chars().all(|c| c.is_ascii_digit())
}

fn is_dated_backup_name(name: &str) -> bool {
    // Auto copies only: ojordesk-YYYY-MM-DD.db
    // Manual button copies keep 17H25min in the name and are not pruned here.
    name.starts_with("ojordesk-")
        && name.ends_with(".db")
        && name.len() == "ojordesk-YYYY-MM-DD.db".len()
}

fn collect_dated_backups(folder: &std::path::Path, dated: &mut Vec<PathBuf>) -> Result<(), String> {
    let entries = std::fs::read_dir(folder).map_err(|e| format!("read_dir: {e}"))?;
    for entry in entries.flatten() {
        let path = entry.path();
        let name = entry.file_name();
        let name = name.to_string_lossy();
        if path.is_dir() && is_year_folder_name(&name) {
            collect_dated_backups(&path, dated)?;
            continue;
        }
        if is_dated_backup_name(&name) {
            dated.push(path);
        }
    }
    Ok(())
}

/// Delete older auto copies `ojordesk-YYYY-MM-DD.db`; keep the newest `keep` by name.
/// Manual button copies (`ojordesk-YYYY-MM-DD-17H25min.db`) stay until the clerk deletes them.
/// Looks in the backup root (older copies) and in year folders such as `2027`.
#[tauri::command]
pub fn backup_prune_dated(dir: String, keep: u32) -> Result<u32, String> {
    let keep = keep.max(1) as usize;
    let folder = std::path::Path::new(dir.trim());
    if !folder.is_dir() {
        return Ok(0);
    }
    let mut dated: Vec<PathBuf> = Vec::new();
    collect_dated_backups(folder, &mut dated)?;
    dated.sort_by(|a, b| b.file_name().cmp(&a.file_name()));
    let mut removed = 0u32;
    for path in dated.into_iter().skip(keep) {
        if std::fs::remove_file(&path).is_ok() {
            removed += 1;
        }
    }
    Ok(removed)
}

/// Consistent snapshot via `VACUUM INTO` (safe while DB is open).
/// Writes the snapshot next to the live DB first, then copies it to `dest_path`.
/// Direct `VACUUM INTO` onto a USB / FAT stick often fails with a disk I/O error.
/// Async command so Tauri runs it off the main UI thread.
#[tauri::command]
pub async fn db_backup(
    app: AppHandle,
    state: State<'_, DbState>,
    dest_path: String,
) -> Result<(), String> {
    let dest = dest_path.trim().to_string();
    if dest.is_empty() {
        return Err("dest_path empty".into());
    }
    if let Some(parent) = std::path::Path::new(&dest).parent() {
        if !parent.as_os_str().is_empty() {
            std::fs::create_dir_all(parent).map_err(|e| format!("create dest dir: {e}"))?;
        }
    }

    let live = db_path(&app)?;
    let tmp_dir = live
        .parent()
        .ok_or_else(|| "app data dir".to_string())?;
    let tmp = tmp_dir.join(format!("ojordesk.backup-tmp-{}.db", chrono_like_stamp()));
    if tmp.exists() {
        std::fs::remove_file(&tmp).map_err(|e| format!("remove temp backup: {e}"))?;
    }
    let tmp_sql = tmp.to_string_lossy().replace('\'', "''").replace('\\', "/");
    let vacuum_res = with_conn(&state, &app, |conn| {
        conn.execute_batch(&format!("VACUUM INTO '{tmp_sql}';"))
            .map_err(|e| format!("VACUUM INTO: {e}"))?;
        Ok(())
    });
    if let Err(e) = vacuum_res {
        let _ = std::fs::remove_file(&tmp);
        return Err(e);
    }

    if std::path::Path::new(&dest).exists() {
        if let Err(e) = std::fs::remove_file(&dest) {
            let _ = std::fs::remove_file(&tmp);
            return Err(format!("remove existing backup: {e}"));
        }
    }
    let copy_res = std::fs::copy(&tmp, &dest).map_err(|e| format!("copy backup: {e}"));
    let _ = std::fs::remove_file(&tmp);
    copy_res.map(|_| ())
}

/// Result of keeping this PC's accounts after a restore.
#[derive(Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountMergeReport {
    /// Same username on both PCs: this PC's password, name, status and roles were kept.
    pub kept_own: u32,
    /// Only on this PC: added to the restored DB with this PC's password.
    pub added_own: u32,
    /// Deleted in the restored DB: left deleted, not re-added.
    pub skipped_deleted: u32,
    /// Absolute path of the copy of this PC's previous DB.
    pub safety_copy_path: String,
}

/// Merge this PC's accounts (`own` = pre-restore copy) into the restored DB (`restored`).
/// - Same username → the restored row keeps its id, but takes this PC's password, name, status and roles.
/// - Only on this PC → added with its password and roles.
/// - Accounts only in the restored DB stay untouched.
/// Runs in one transaction: either every account is merged or none is.
fn merge_accounts_keep_own(
    restored: &Connection,
    own: &Connection,
) -> Result<AccountMergeReport, String> {
    type OwnUser = (String, String, String, Option<String>, i64);
    let mut own_users: Vec<OwnUser> = Vec::new();
    {
        let mut stmt = own
            .prepare("SELECT id, username, password_hash, display_name, is_active FROM users WHERE is_deleted = 0")
            .map_err(|e| format!("read PC accounts: {e}"))?;
        let rows = stmt
            .query_map([], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, String>(2)?,
                    r.get::<_, Option<String>>(3)?,
                    r.get::<_, i64>(4)?,
                ))
            })
            .map_err(|e| format!("read PC accounts: {e}"))?;
        for row in rows {
            own_users.push(row.map_err(|e| format!("read PC accounts: {e}"))?);
        }
    }

    let tx = restored
        .unchecked_transaction()
        .map_err(|e| format!("account merge transaction: {e}"))?;
    let mut report = AccountMergeReport::default();

    for (own_id, username, password_hash, display_name, is_active) in own_users {
        let own_roles: Vec<String> = {
            let mut stmt = own
                .prepare("SELECT role_id FROM user_roles WHERE user_id = ? AND is_deleted = 0")
                .map_err(|e| format!("read PC roles: {e}"))?;
            let rows = stmt
                .query_map([&own_id], |r| r.get::<_, String>(0))
                .map_err(|e| format!("read PC roles: {e}"))?;
            let mut out = Vec::new();
            for row in rows {
                out.push(row.map_err(|e| format!("read PC roles: {e}"))?);
            }
            out
        };

        let existing: Option<(String, i64)> = tx
            .query_row(
                "SELECT id, is_deleted FROM users WHERE username = ? LIMIT 1",
                [&username],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()
            .map_err(|e| format!("account lookup: {e}"))?;

        match existing {
            // Deleted in the restored DB: stays deleted, not re-added.
            Some((_, 1)) => {
                report.skipped_deleted += 1;
            }
            Some((id, _)) => {
                // Same account on both PCs: keep this PC's password, name, status and roles.
                tx.execute(
                    "UPDATE users SET password_hash = ?, display_name = ?, is_active = ?,
                        updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), is_synced = 0
                     WHERE id = ?",
                    params![password_hash, display_name, is_active, id],
                )
                .map_err(|e| format!("update account {username}: {e}"))?;
                tx.execute("DELETE FROM user_roles WHERE user_id = ?", params![id])
                    .map_err(|e| format!("reset roles {username}: {e}"))?;
                insert_user_roles(&tx, &id, &own_roles)?;
                report.kept_own += 1;
            }
            None => {
                // Extra account from this PC: add it. Keep its id unless that id is already taken.
                let id_taken: bool = tx
                    .query_row(
                        "SELECT EXISTS(SELECT 1 FROM users WHERE id = ?)",
                        [&own_id],
                        |r| r.get(0),
                    )
                    .map_err(|e| format!("account id check: {e}"))?;
                let new_id: String = if id_taken {
                    tx.query_row("SELECT lower(hex(randomblob(16)))", [], |r| r.get(0))
                        .map_err(|e| format!("new account id: {e}"))?
                } else {
                    own_id.clone()
                };
                tx.execute(
                    "INSERT INTO users (id, username, password_hash, display_name, is_active,
                        created_at, updated_at, is_deleted, is_synced)
                     VALUES (?, ?, ?, ?, ?,
                        strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 0, 0)",
                    params![new_id, username, password_hash, display_name, is_active],
                )
                .map_err(|e| format!("add account {username}: {e}"))?;
                insert_user_roles(&tx, &new_id, &own_roles)?;
                report.added_own += 1;
            }
        }
    }

    tx.commit().map_err(|e| format!("account merge commit: {e}"))?;
    Ok(report)
}

fn insert_user_roles(conn: &Connection, user_id: &str, role_ids: &[String]) -> Result<(), String> {
    for role_id in role_ids {
        conn.execute(
            "INSERT OR IGNORE INTO user_roles (id, user_id, role_id, created_at, updated_at, is_deleted, is_synced)
             VALUES (lower(hex(randomblob(16))), ?, ?,
                strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 0, 0)",
            params![user_id, role_id],
        )
        .map_err(|e| format!("assign role: {e}"))?;
    }
    Ok(())
}

/// Replace live DB with a backup file, then keep this PC's accounts (see `merge_accounts_keep_own`).
/// A safety copy of the previous DB is always written first.
/// `safety_path` is the findable copy shown to the user; if empty, the copy stays next to the live DB.
#[tauri::command]
pub fn db_restore(
    app: AppHandle,
    state: State<'_, DbState>,
    source_path: String,
    safety_path: Option<String>,
) -> Result<AccountMergeReport, String> {
    let source = source_path.trim();
    if source.is_empty() {
        return Err("source_path empty".into());
    }
    if !std::path::Path::new(source).is_file() {
        return Err(format!("backup file not found: {source}"));
    }
    let dest = db_path(&app)?;

    {
        let mut guard = state
            .conn
            .lock()
            .map_err(|_| "DB lock poisoned".to_string())?;
        *guard = None; // drop live connection before overwrite
    }

    let stamp = chrono_like_stamp();
    let mut own_copy: Option<PathBuf> = None;
    if dest.exists() {
        let requested = safety_path
            .as_deref()
            .map(str::trim)
            .filter(|p| !p.is_empty())
            .map(PathBuf::from);
        let safety = match requested {
            Some(path) => {
                if let Some(parent) = path.parent() {
                    if !parent.as_os_str().is_empty() {
                        std::fs::create_dir_all(parent)
                            .map_err(|e| format!("create safety dir: {e}"))?;
                    }
                }
                path
            }
            None => dest.with_extension(format!("pre-restore-{stamp}.db")),
        };
        std::fs::copy(&dest, &safety).map_err(|e| format!("safety copy: {e}"))?;
        own_copy = Some(safety);
    }

    std::fs::copy(source, &dest).map_err(|e| format!("restore copy: {e}"))?;

    // Verify the restored file opens.
    let (key, _) = get_or_create_secret(DB_KEY_ACCOUNT)?;
    let conn = open_connection(&dest, &key)?;

    // Keep this PC's accounts: merge them into the restored DB before it is used.
    let mut report = match &own_copy {
        Some(path) => {
            let own = open_connection(path, &key).map_err(|e| {
                format!("{e} (copie de sécurité: {})", path.display())
            })?;
            merge_accounts_keep_own(&conn, &own).map_err(|e| {
                format!("{e} — la base est restaurée, copie de sécurité de vos comptes: {}", path.display())
            })?
        }
        None => AccountMergeReport::default(),
    };
    if let Some(path) = &own_copy {
        report.safety_copy_path = path.to_string_lossy().into_owned();
    }

    let mut guard = state
        .conn
        .lock()
        .map_err(|_| "DB lock poisoned".to_string())?;
    *guard = Some(conn);
    Ok(report)
}

/// Delete live DB (after safety copy). Frontend should reload so migrations recreate schema.
#[tauri::command]
pub fn db_factory_reset(app: AppHandle, state: State<'_, DbState>) -> Result<(), String> {
    let dest = db_path(&app)?;

    {
        let mut guard = state
            .conn
            .lock()
            .map_err(|_| "DB lock poisoned".to_string())?;
        *guard = None;
    }

    let stamp = chrono_like_stamp();
    if dest.exists() {
        let safety = dest.with_extension(format!("pre-reset-{stamp}.db"));
        std::fs::copy(&dest, &safety).map_err(|e| format!("safety copy: {e}"))?;
        std::fs::remove_file(&dest).map_err(|e| format!("remove db: {e}"))?;
    }

    for suffix in ["-wal", "-shm", "-journal"] {
        let side = PathBuf::from(format!("{}{}", dest.display(), suffix));
        if side.exists() {
            let _ = std::fs::remove_file(&side);
        }
    }

    Ok(())
}

fn chrono_like_stamp() -> String {
    use std::time::{SystemTime, UNIX_EPOCH};
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    format!("{secs}")
}

/// Local Windows clock for backup file names, e.g. `2026-12-26-17H25min`.
/// With seconds: `2026-12-26-17H25min43s` (restore safety copy).
#[tauri::command]
pub fn local_backup_stamp(with_seconds: Option<bool>) -> String {
    #[cfg(windows)]
    {
        let t = unsafe { windows::Win32::System::SystemInformation::GetLocalTime() };
        if with_seconds.unwrap_or(false) {
            return format!(
                "{:04}-{:02}-{:02}-{:02}H{:02}min{:02}s",
                t.wYear, t.wMonth, t.wDay, t.wHour, t.wMinute, t.wSecond
            );
        }
        return format!(
            "{:04}-{:02}-{:02}-{:02}H{:02}min",
            t.wYear, t.wMonth, t.wDay, t.wHour, t.wMinute
        );
    }
    #[cfg(not(windows))]
    {
        let _ = with_seconds;
        chrono_like_stamp()
    }
}
