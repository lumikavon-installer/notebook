#[test]
fn desktop_update_commands_are_absent_from_ipc() {
    let handler = include_str!("../src/lib.rs");
    let permissions = include_str!("../permissions/application-commands.toml");

    for command in ["check_for_app_update", "download_and_install_app_update"] {
        assert!(!handler.contains(command), "IPC registers {command}");
        assert!(!permissions.contains(command), "ACL grants {command}");
    }
}

#[test]
fn desktop_updater_plugin_is_absent_from_capabilities_and_dependencies() {
    let capabilities = include_str!("../capabilities/default.json");
    let manifest = include_str!("../Cargo.toml");

    assert!(!capabilities.contains("\"updater:"));
    assert!(!manifest.contains("tauri-plugin-updater"));
}
