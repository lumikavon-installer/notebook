use super::blocking::run_blocking;
use crate::preference_sync_runtime::handle;
use serde_json::Value;

#[tauri::command]
pub async fn preference_sync_status(app: tauri::AppHandle) -> Result<Value, String> {
    run_blocking(move || handle(&app)?.status())
        .await
        .map_err(|_| "SYNC_CONFIG")?
}

#[tauri::command]
pub async fn preference_sync_now(app: tauri::AppHandle) -> Result<Value, String> {
    run_blocking(move || handle(&app)?.sync_now())
        .await
        .map_err(|_| "SYNC_CONFIG")?
}

#[tauri::command]
pub async fn preference_sync_set_enabled(
    app: tauri::AppHandle,
    enabled: bool,
) -> Result<Value, String> {
    run_blocking(move || handle(&app)?.set_enabled(enabled))
        .await
        .map_err(|_| "SYNC_CONFIG")?
}

#[tauri::command]
pub async fn preference_sync_set_auto(
    app: tauri::AppHandle,
    enabled: bool,
) -> Result<Value, String> {
    run_blocking(move || handle(&app)?.set_auto_sync(enabled))
        .await
        .map_err(|_| "SYNC_CONFIG")?
}
