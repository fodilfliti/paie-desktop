//! Encrypted SQLite (SQLCipher) + OS keyring for the local DB key.
//! Browser/dev path stays on sql.js (see apps/desktop client.ts).

use std::path::PathBuf;
use std::sync::Mutex;

use keyring::Entry;
use rusqlite::{params_from_iter, types::Value as SqlValue, Connection};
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
    let e = entry(account)?;
    match e.get_password() {
        Ok(p) if !p.trim().is_empty() => Ok((p, false)),
        _ => {
            let key = generate_hex_key_32()?;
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

#[tauri::command]
pub fn keyring_get_or_create_e2ee_key() -> Result<String, String> {
    let (key, _) = get_or_create_secret(E2EE_KEY_ACCOUNT)?;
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
