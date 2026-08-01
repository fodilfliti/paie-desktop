// Prevents additional console window on Windows in release
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod db;
mod legacy;

#[tauri::command]
fn app_name() -> String {
    "OjorDesk".into()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .manage(db::DbState::default())
        .invoke_handler(tauri::generate_handler![
            app_name,
            legacy::legacy_fetch_bundle,
            db::keyring_status,
            db::keyring_get_or_create_db_key,
            db::keyring_get_or_create_e2ee_key,
            db::db_exec,
            db::db_run,
            db::db_select,
            db::db_backup,
            db::backup_probe_targets,
            db::backup_prune_dated,
            db::db_restore,
            db::db_factory_reset,
        ])
        .run(tauri::generate_context!())
        .expect("error while running OjorDesk");
}
