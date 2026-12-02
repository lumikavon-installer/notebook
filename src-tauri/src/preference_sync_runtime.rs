use ai_config_sync::{SyncHandle, SyncOptions};
use std::sync::{Arc, Mutex};
use tauri::{Emitter, Manager};

#[derive(Default)]
pub(crate) struct PreferenceSync(Mutex<Option<SyncHandle>>);

pub(crate) fn start(app: &tauri::AppHandle) {
    app.manage(PreferenceSync::default());
    let app = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let result = (|| {
            let events = app.clone();
            let adapter = crate::preference_sync::PreferencesAdapter::for_app(move || {
                let _ = events.emit("preferences-changed", ());
            })?;
            let path = crate::settings::preferred_app_config_path("settings.json")
                .map_err(|_| "SYNC_CONFIG")?;
            ai_config_sync::start(
                SyncOptions {
                    app_id: "notebook".into(),
                    app_name: "notebook".into(),
                    config_id: "preferences".into(),
                    label: "Portable preferences".into(),
                    state_dir: path.parent().ok_or("SYNC_CONFIG")?.to_path_buf(),
                },
                Arc::new(adapter),
            )
        })();
        match result {
            Ok(handle) => {
                if let Ok(mut state) = app.state::<PreferenceSync>().inner().0.lock() {
                    *state = Some(handle);
                }
            }
            Err(_) => log::warn!("Preference sync unavailable"),
        }
    });
}

pub(crate) fn handle(app: &tauri::AppHandle) -> Result<SyncHandle, String> {
    app.try_state::<PreferenceSync>()
        .and_then(|state| state.inner().0.lock().ok()?.clone())
        .ok_or_else(|| "AGENT_UNAVAILABLE".into())
}

pub(crate) fn local_changed(app: &tauri::AppHandle) {
    // Called after committing and dropping the settings lock. A bridge error does
    // not turn a successful local save into a failed save.
    if let Ok(handle) = handle(app) {
        let _ = handle.local_changed();
    }
    let _ = app.emit("preferences-changed", ());
}
