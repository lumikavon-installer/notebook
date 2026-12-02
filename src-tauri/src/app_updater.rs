use serde::Serialize;
use std::path::Path;
use std::process::{Command, Stdio};
use std::time::Duration;
use tauri::{ipc::Channel, AppHandle, Runtime};
use tauri_plugin_updater::UpdaterExt;
mod timeout;
use timeout::timeout_updater_check;

const UPDATER_HTTP_TIMEOUT: Duration = Duration::from_secs(120);
pub const SYSTEM_PACKAGE_UPDATE_MESSAGE: &str = "system-package-updates-use-package-manager";

fn system_package_update_required() -> bool {
    let is_linux = cfg!(target_os = "linux");
    let is_appimage = std::env::var_os("APPIMAGE").is_some();
    let is_system_package = is_linux
        && !is_appimage
        && std::fs::read_link("/proc/self/exe")
            .is_ok_and(|executable| package_manager_owns_executable(&executable));
    requires_package_manager_update(is_linux, is_appimage, is_system_package)
}

fn package_manager_owns_executable(executable: &Path) -> bool {
    ["dpkg-query", "rpm"].into_iter().any(|manager| {
        let mut command = Command::new(manager);
        if manager == "dpkg-query" {
            command.arg("--search");
        } else {
            command.arg("-qf");
        }
        command
            .arg(executable)
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
            .is_ok_and(|status| status.success())
    })
}

fn requires_package_manager_update(
    is_linux: bool,
    is_appimage: bool,
    is_system_package: bool,
) -> bool {
    is_linux && !is_appimage && is_system_package
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppUpdateMetadata {
    pub current_version: String,
    pub version: String,
    pub date: Option<String>,
    pub body: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "event", content = "data")]
pub enum AppUpdateDownloadEvent {
    #[serde(rename_all = "camelCase")]
    Started {
        content_length: Option<u64>,
    },
    #[serde(rename_all = "camelCase")]
    Progress {
        chunk_length: usize,
    },
    Finished,
}

pub(crate) fn has_update_endpoint(config: Option<&serde_json::Value>) -> bool {
    config
        .and_then(|value| value.get("endpoints"))
        .and_then(serde_json::Value::as_array)
        .is_some_and(|endpoints| {
            endpoints
                .iter()
                .any(|endpoint| endpoint.as_str().is_some_and(|url| !url.trim().is_empty()))
        })
}

pub async fn check_for_app_update<R: Runtime>(
    app_handle: AppHandle<R>,
    _release_channel: Option<String>,
) -> Result<Option<AppUpdateMetadata>, String> {
    if !has_update_endpoint(app_handle.config().plugins.0.get("updater")) {
        return Ok(None);
    }
    if system_package_update_required() {
        return Err(SYSTEM_PACKAGE_UPDATE_MESSAGE.to_string());
    }
    let updater = app_handle
        .updater_builder()
        .timeout(UPDATER_HTTP_TIMEOUT)
        .build()
        .map_err(|error| format!("Failed to configure updater: {error}"))?;
    let update = timeout_updater_check(
        || async { updater.check().await.map_err(|error| error.to_string()) },
        UPDATER_HTTP_TIMEOUT,
    )
    .await
    .map_err(|_| "Update check timed out".to_string())?
    .map_err(|error| format!("Failed to check for updates: {error}"))?;
    Ok(update.map(|update| AppUpdateMetadata {
        current_version: update.current_version,
        version: update.version,
        date: update.date.map(|value| value.to_string()),
        body: update.body,
    }))
}

pub async fn download_and_install_app_update<R: Runtime>(
    app_handle: AppHandle<R>,
    _release_channel: Option<String>,
    expected_version: String,
    on_event: Channel<AppUpdateDownloadEvent>,
) -> Result<(), String> {
    if !has_update_endpoint(app_handle.config().plugins.0.get("updater")) {
        return Err("No notebook update source is configured".into());
    }
    if system_package_update_required() {
        return Err(SYSTEM_PACKAGE_UPDATE_MESSAGE.to_string());
    }
    let updater = app_handle
        .updater_builder()
        .timeout(UPDATER_HTTP_TIMEOUT)
        .build()
        .map_err(|error| format!("Failed to configure updater: {error}"))?;
    let update = timeout_updater_check(
        || async { updater.check().await.map_err(|error| error.to_string()) },
        UPDATER_HTTP_TIMEOUT,
    )
    .await
    .map_err(|_| "Update check timed out".to_string())?
    .map_err(|error| format!("Failed to refresh update metadata: {error}"))?
    .ok_or_else(|| "No update is currently available".to_string())?;
    if update.version != expected_version {
        return Err("The available update version has changed; check again".into());
    }
    let mut started = false;
    update
        .download_and_install(
            |chunk_length, content_length| {
                if !started {
                    started = true;
                    let _ = on_event.send(AppUpdateDownloadEvent::Started { content_length });
                }
                let _ = on_event.send(AppUpdateDownloadEvent::Progress { chunk_length });
            },
            || {
                let _ = on_event.send(AppUpdateDownloadEvent::Finished);
            },
        )
        .await
        .map_err(|error| format!("Failed to download and install update: {error}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn updates_require_an_explicit_notebook_endpoint() {
        assert!(!has_update_endpoint(None));
        assert!(!has_update_endpoint(Some(&json!({}))));
        assert!(!has_update_endpoint(Some(&json!({"endpoints": []}))));
        assert!(!has_update_endpoint(Some(
            &json!({"endpoints": [null, " "]})
        )));
        assert!(has_update_endpoint(Some(&json!({
            "endpoints": ["https://example.com/notebook/latest.json"]
        }))));
    }

    #[test]
    fn metadata_keeps_the_renderer_contract() {
        let metadata = AppUpdateMetadata {
            current_version: "0.1.0".into(),
            version: "0.2.0".into(),
            date: None,
            body: None,
        };
        assert_eq!(
            serde_json::to_value(metadata).unwrap()["currentVersion"],
            "0.1.0"
        );
        assert_eq!(
            serde_json::to_value(AppUpdateDownloadEvent::Progress { chunk_length: 512 }).unwrap(),
            json!({"event": "Progress", "data": {"chunkLength": 512}})
        );
    }
}
