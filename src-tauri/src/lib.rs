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
        .plugin(tauri_plugin_sql::Builder::default().build())
        .invoke_handler(tauri::generate_handler![
            app_name,
            legacy::legacy_fetch_bundle
        ])
        .run(tauri::generate_context!())
        .expect("error while running OjorDesk");
}
