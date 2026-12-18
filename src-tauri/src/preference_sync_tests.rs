use super::*;
use ai_config_sync::ConfigAdapter;
use serde_json::json;

const LEGACY_TELEMETRY_KEYS: &[&str] = &[
    "telemetry_consent",
    "crash_reporting_enabled",
    "analytics_enabled",
    "anonymous_id",
];

fn fixture() -> (tempfile::TempDir, PreferencesAdapter) {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("settings.json");
    std::fs::write(
        &path,
        serde_json::to_vec(&json!({
            "theme_mode": "light", "git_path": "/private/git", "git_enabled": false,
            "autogit_enabled": false, "telemetry_consent": true, "crash_reporting_enabled": true,
            "analytics_enabled": false, "anonymous_id": "local-id",
            "launch_at_login": true, "automatic_update_checks_enabled": false,
        "ai_workspace_conversations": [{"id":"one", "title":"private title"}],
        "ai_model_providers": [{"id":"local", "name":"Private", "kind":"open_ai_compatible", "base_url":"http://localhost:9999", "api_key_storage":"env", "api_key_env_var":"PRIVATE_KEY", "headers":{"Authorization":"synthetic-secret"}, "models":[]}],
            "future_local_setting": {"path":"/private/vault"}
        }))
        .unwrap(),
    )
    .unwrap();
    (dir, PreferencesAdapter::new(path, || {}))
}

#[test]
fn remote_preferences_preserve_local_only_data_drop_telemetry_and_reject_stale_digest() {
    let (_dir, adapter) = fixture();
    let before = adapter.read().unwrap();
    assert_eq!(before.as_object().unwrap().len(), 15);
    assert!(!before.to_string().contains("private"));
    let sha = ai_config_sync::digest(&before).unwrap();
    let mut remote = before.clone();
    remote["theme_mode"] = json!("dark");
    adapter.apply(remote, &sha).unwrap();
    let saved: Value = serde_json::from_slice(&std::fs::read(&adapter.path).unwrap()).unwrap();
    assert_eq!(saved["theme_mode"], "dark");
    assert_eq!(saved["git_path"], "/private/git");
    assert_eq!(saved["git_enabled"], false);
    assert_eq!(saved["autogit_enabled"], false);
    for key in LEGACY_TELEMETRY_KEYS {
        assert!(saved.get(key).is_none(), "Unexpected persisted key {key}");
    }
    assert_eq!(saved["launch_at_login"], true);
    assert_eq!(saved["automatic_update_checks_enabled"], false);
    assert_eq!(
        saved["ai_workspace_conversations"][0]["title"],
        "private title"
    );
    assert_eq!(saved["future_local_setting"]["path"], "/private/vault");
    assert_eq!(
        saved["ai_model_providers"][0]["headers"]["Authorization"],
        "synthetic-secret"
    );
    assert_eq!(
        adapter.apply(before, &sha).unwrap_err(),
        "SYNC_LOCAL_CHANGED"
    );
}

#[test]
fn invalid_or_local_only_fields_do_not_mutate_settings() {
    let (_dir, adapter) = fixture();
    let before = adapter.read().unwrap();
    let sha = ai_config_sync::digest(&before).unwrap();
    for (key, value) in [
        ("theme_mode", json!("invalid")),
        ("ai_features_enabled", json!("true")),
        ("default_ai_target", json!("/private/path")),
        ("launch_at_login", json!(false)),
    ] {
        let mut invalid = before.clone();
        invalid[key] = value;
        assert_eq!(adapter.apply(invalid, &sha).unwrap_err(), "SYNC_CONFIG");
        assert_eq!(adapter.read().unwrap(), before);
    }
}

#[test]
fn stale_user_save_cannot_overwrite_remote_preferences() {
    let (_dir, adapter) = fixture();
    let snapshot = snapshot_at(&adapter.path).unwrap();
    let before = adapter.read().unwrap();
    let mut remote = before.clone();
    remote["theme_mode"] = json!("dark");
    adapter
        .apply(remote, &ai_config_sync::digest(&before).unwrap())
        .unwrap();
    assert_eq!(
        save_draft_at(&adapter.path, snapshot).unwrap_err(),
        "SYNC_LOCAL_CHANGED"
    );
    assert_eq!(adapter.read().unwrap()["theme_mode"], "dark");
}

#[test]
fn local_save_returns_a_fresh_revision_without_persisting_the_ipc_revision() {
    let (_dir, adapter) = fixture();
    let mut draft = snapshot_at(&adapter.path).unwrap();
    let snapshot = serde_json::to_value(&draft).unwrap();
    for key in LEGACY_TELEMETRY_KEYS {
        assert!(snapshot.get(key).is_none(), "Unexpected settings key {key}");
    }
    let previous_revision = draft.settings_revision.clone();
    draft.settings.theme_mode = Some("dark".into());
    let saved = save_draft_at(&adapter.path, draft).unwrap();
    assert_ne!(saved.settings_revision, previous_revision);
    assert_eq!(saved.settings.theme_mode.as_deref(), Some("dark"));
    let persisted = raw_at(&adapter.path).unwrap();
    assert!(persisted.get("settings_revision").is_none());
    for key in LEGACY_TELEMETRY_KEYS {
        assert!(
            persisted.get(key).is_none(),
            "Unexpected persisted key {key}"
        );
    }
    assert_eq!(persisted["future_local_setting"]["path"], "/private/vault");
    assert_eq!(
        saved.settings_revision,
        ai_config_sync::digest(&persisted).unwrap()
    );
}

#[test]
fn concurrent_callbacks_commit_exactly_one_revision() {
    let (_dir, adapter) = fixture();
    let value = adapter.read().unwrap();
    let sha = ai_config_sync::digest(&value).unwrap();
    let adapter = std::sync::Arc::new(adapter);
    let barrier = std::sync::Arc::new(std::sync::Barrier::new(2));
    let workers: Vec<_> = ["dark", "system"]
        .into_iter()
        .map(|theme| {
            let adapter = adapter.clone();
            let barrier = barrier.clone();
            let sha = sha.clone();
            let mut next = value.clone();
            next["theme_mode"] = json!(theme);
            std::thread::spawn(move || {
                barrier.wait();
                adapter.apply(next, &sha)
            })
        })
        .collect();
    let results: Vec<_> = workers
        .into_iter()
        .map(|worker| worker.join().unwrap())
        .collect();
    assert_eq!(results.iter().filter(|result| result.is_ok()).count(), 1);
    assert_eq!(
        results
            .iter()
            .filter_map(|result| result.as_ref().err())
            .next()
            .unwrap(),
        "SYNC_LOCAL_CHANGED"
    );
    assert!(matches!(
        adapter.read().unwrap()["theme_mode"].as_str(),
        Some("dark" | "system")
    ));
}

#[test]
fn portable_model_target_keeps_version_tags_without_exporting_provider_metadata() {
    let (_dir, adapter) = fixture();
    let before = adapter.read().unwrap();
    let mut remote = before.clone();
    remote["default_ai_target"] = json!("model:ollama/qwen2.5:7b");
    adapter
        .apply(remote, &ai_config_sync::digest(&before).unwrap())
        .unwrap();
    let exported = adapter.read().unwrap();
    assert_eq!(exported["default_ai_target"], "model:ollama/qwen2.5:7b");
    assert!(exported.get("ai_model_providers").is_none());
}
