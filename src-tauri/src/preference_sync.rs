//! Desktop portable preferences.
use crate::settings::{self, Settings};
use ai_config_sync::{ConfigAdapter, Result};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{path::PathBuf, sync::Arc};

macro_rules! portable_preferences {
    ($($field:ident: $ty:ty),+ $(,)?) => {
        #[derive(Serialize, Deserialize)]
        #[serde(deny_unknown_fields)]
        struct PortablePreferences { $( $field: Option<$ty> ),+ }
        impl From<Settings> for PortablePreferences {
            fn from(settings: Settings) -> Self { Self { $($field: settings.$field),+ } }
        }
    };
}

portable_preferences! {
    theme_mode: String, ui_language: String, date_display_format: String, note_width_mode: String,
    sidebar_type_pluralization_enabled: bool, initial_h1_auto_rename_enabled: bool,
    auto_advance_inbox_after_organize: bool, hide_gitignored_files: bool,
    all_notes_show_pdfs: bool, all_notes_show_images: bool, all_notes_show_unsupported: bool,
    multi_workspace_enabled: bool, ai_features_enabled: bool,
    default_ai_agent: String, default_ai_target: String,
}

fn valid_target(target: &str) -> bool {
    if let Some(agent) = target.strip_prefix("agent:") {
        return settings::normalize_default_ai_agent(Some(agent)).as_deref() == Some(agent);
    }
    target.strip_prefix("model:").is_some_and(|id| {
        id.len() <= 200
            && id
                .split_once('/')
                .is_some_and(|(provider, model)| !provider.contains(':') && !model.contains(":/"))
            && !id.contains("..")
            && id.split('/').all(|part| !part.is_empty())
            && id
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b"-_./:".contains(&b))
    })
}

fn portable(settings: Settings) -> Result<Value> {
    let mut preferences = PortablePreferences::from(settings);
    preferences.default_ai_target = preferences.default_ai_target.filter(|id| valid_target(id));
    serde_json::to_value(preferences).map_err(|_| "SYNC_CONFIG".into())
}

fn validate(value: Value) -> Result<Value> {
    // Require the complete schema; null explicitly means the application's default.
    if value.as_object().map(|v| v.len()) != Some(15) {
        return Err("SYNC_CONFIG".into());
    }
    let _: PortablePreferences =
        serde_json::from_value(value.clone()).map_err(|_| "SYNC_CONFIG")?;
    let settings: Settings = serde_json::from_value(value.clone()).map_err(|_| "SYNC_CONFIG")?;
    if portable(settings::normalize_settings(settings))? != value {
        return Err("SYNC_CONFIG".into());
    }
    Ok(value)
}

fn raw_at(path: &PathBuf) -> Result<Value> {
    match std::fs::read(path) {
        Ok(bytes) => serde_json::from_slice::<Value>(&bytes)
            .map_err(|_| "SYNC_CONFIG".into())
            .and_then(|v| {
                if v.is_object() {
                    Ok(v)
                } else {
                    Err("SYNC_CONFIG".into())
                }
            }),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(serde_json::json!({})),
        Err(_) => Err("SYNC_CONFIG".into()),
    }
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SettingsSnapshot {
    #[serde(flatten)]
    pub settings: Settings,
    pub settings_revision: String,
}

pub(crate) fn snapshot_at(path: &PathBuf) -> Result<SettingsSnapshot> {
    let raw = raw_at(path)?;
    Ok(SettingsSnapshot {
        settings: settings::normalize_settings(
            serde_json::from_value(raw.clone()).map_err(|_| "SYNC_CONFIG")?,
        ),
        settings_revision: ai_config_sync::digest(&raw)?,
    })
}

fn save_draft_unlocked(
    path: &PathBuf,
    source: &PathBuf,
    draft: SettingsSnapshot,
) -> Result<SettingsSnapshot> {
    let mut current = raw_at(source)?;
    if ai_config_sync::digest(&current)? != draft.settings_revision {
        return Err("SYNC_LOCAL_CHANGED".into());
    }
    let settings = settings::normalize_settings(draft.settings);
    let next = serde_json::to_value(settings).map_err(|_| "SYNC_CONFIG")?;
    let object = current.as_object_mut().ok_or("SYNC_CONFIG")?;
    object.extend(next.as_object().ok_or("SYNC_CONFIG")?.clone());
    object.remove("hidden_defaults");
    settings::remove_legacy_telemetry_settings(object);
    settings::atomic_settings_write(
        path,
        &serde_json::to_vec_pretty(&current).map_err(|_| "SYNC_CONFIG")?,
    )?;
    snapshot_at(path)
}

#[cfg(test)]
fn save_draft_at(path: &PathBuf, draft: SettingsSnapshot) -> Result<SettingsSnapshot> {
    settings::with_settings_lock(path, || save_draft_unlocked(path, path, draft))
}

pub(crate) fn snapshot() -> Result<SettingsSnapshot> {
    let path = settings::preferred_app_config_path("settings.json").map_err(|_| "SYNC_CONFIG")?;
    settings::with_settings_lock(&path, || {
        snapshot_at(&settings::settings_path().map_err(|_| "SYNC_CONFIG")?)
    })
}

pub(crate) fn save_draft(draft: SettingsSnapshot) -> Result<SettingsSnapshot> {
    let path = settings::preferred_app_config_path("settings.json").map_err(|_| "SYNC_CONFIG")?;
    settings::with_settings_lock(&path, || {
        save_draft_unlocked(
            &path,
            &settings::settings_path().map_err(|_| "SYNC_CONFIG")?,
            draft,
        )
    })
}

pub(crate) struct PreferencesAdapter {
    path: PathBuf,
    fallback: Option<PathBuf>,
    changed: Arc<dyn Fn() + Send + Sync>,
}

impl PreferencesAdapter {
    pub(crate) fn new(path: PathBuf, changed: impl Fn() + Send + Sync + 'static) -> Self {
        Self {
            path,
            fallback: None,
            changed: Arc::new(changed),
        }
    }

    pub(crate) fn for_app(changed: impl Fn() + Send + Sync + 'static) -> Result<Self> {
        let mut adapter = Self::new(
            settings::preferred_app_config_path("settings.json").map_err(|_| "SYNC_CONFIG")?,
            changed,
        );
        adapter.fallback = Some(settings::settings_path().map_err(|_| "SYNC_CONFIG")?);
        Ok(adapter)
    }

    fn source(&self) -> &PathBuf {
        if self.path.exists() {
            &self.path
        } else {
            self.fallback.as_ref().unwrap_or(&self.path)
        }
    }

    fn read_unlocked(&self) -> Result<Value> {
        let settings: Settings =
            serde_json::from_value(raw_at(self.source())?).map_err(|_| "SYNC_CONFIG")?;
        portable(settings::normalize_settings(settings))
    }
}

impl ConfigAdapter for PreferencesAdapter {
    fn read(&self) -> Result<Value> {
        settings::with_settings_lock(&self.path, || self.read_unlocked())
    }

    fn apply(&self, value: Value, expected_sha256: &str) -> Result<()> {
        let value = validate(value)?;
        settings::with_settings_lock(&self.path, || {
            if ai_config_sync::digest(&self.read_unlocked()?)? != expected_sha256 {
                return Err("SYNC_LOCAL_CHANGED".into());
            }
            let mut current = raw_at(self.source())?;
            let object = current.as_object_mut().ok_or("SYNC_CONFIG")?;
            object.extend(value.as_object().ok_or("SYNC_CONFIG")?.clone());
            settings::remove_legacy_telemetry_settings(object);
            settings::atomic_settings_write(
                &self.path,
                &serde_json::to_vec_pretty(&current).map_err(|_| "SYNC_CONFIG")?,
            )
        })?;
        (self.changed)();
        Ok(())
    }
}

#[cfg(test)]
#[path = "preference_sync_tests.rs"]
mod tests;
