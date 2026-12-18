use std::sync::{
    atomic::{AtomicBool, AtomicU64, Ordering},
    Mutex,
};
use tauri_plugin_global_shortcut::{GlobalShortcut, Shortcut, ShortcutState};

use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager, Runtime, Window, WindowEvent,
};

pub const AUTOSTART_ARG: &str = "--autostart";
pub const TRAY_ID: &str = "notebook-tray";
const TRAY_SHOW_ID: &str = "notebook-tray-show";
const TRAY_QUIT_ID: &str = "notebook-tray-quit";
static TRAY_AVAILABLE: AtomicBool = AtomicBool::new(false);
static ACTIVE_SHORTCUT: Mutex<Option<Shortcut>> = Mutex::new(None);
static ACTIVE_SHORTCUT_ID: AtomicU64 = AtomicU64::new(0);
const DEFAULT_WINDOW_SHORTCUT: &str = "Alt+N";

pub(crate) fn launched_at_login_from(args: &[String]) -> bool {
    args.iter().any(|arg| arg.trim() == AUTOSTART_ARG)
}

pub(crate) fn should_start_hidden(launched_at_login: bool, start_silently: Option<bool>) -> bool {
    launched_at_login && start_silently.unwrap_or(false)
}

fn tray_labels(ui_language: Option<&str>) -> (&'static str, &'static str) {
    match ui_language.map(str::trim) {
        Some("zh-CN") => ("显示 notebook", "退出 notebook"),
        Some("zh-TW") => ("顯示 notebook", "結束 notebook"),
        _ => ("Show notebook", "Quit notebook"),
    }
}

pub fn show_main_window<R: Runtime>(app: &AppHandle<R>) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn should_show_on_shortcut(visible: bool, minimized: bool) -> bool {
    !visible || minimized
}

fn should_handle_shortcut(active_id: u64, shortcut: &Shortcut, state: ShortcutState) -> bool {
    state == ShortcutState::Pressed && active_id == u64::from(shortcut.id()) + 1
}

fn toggle_main_window<R: Runtime>(app: &AppHandle<R>) {
    if let Some(window) = app.get_webview_window("main") {
        let visible = window.is_visible().unwrap_or(false);
        let minimized = window.is_minimized().unwrap_or(false);
        if should_show_on_shortcut(visible, minimized) {
            show_main_window(app);
        } else if tray_available() {
            let _ = window.hide();
        }
    }
}

fn parse_window_shortcut(value: &str) -> Result<Shortcut, String> {
    let parts: Vec<_> = value.split('+').map(str::trim).collect();
    if !(2..=5).contains(&parts.len()) || parts.iter().any(|part| part.is_empty()) {
        return Err("WINDOW_SHORTCUT_INVALID".into());
    }
    let mut modifiers = 0u8;
    for part in &parts[..parts.len() - 1] {
        let bit = match part.to_ascii_lowercase().as_str() {
            "ctrl" | "control" => 1,
            "alt" => 2,
            "shift" => 4,
            "super" | "cmd" | "command" => 8,
            _ => return Err("WINDOW_SHORTCUT_INVALID".into()),
        };
        if modifiers & bit != 0 {
            return Err("WINDOW_SHORTCUT_INVALID".into());
        }
        modifiers |= bit;
    }
    let key = parts[parts.len() - 1].to_ascii_uppercase();
    if !(key.len() == 1 && key.as_bytes()[0].is_ascii_alphanumeric()
        || matches!(
            key.as_str(),
            "F1" | "F2" | "F3" | "F4" | "F5" | "F6" | "F7" | "F8" | "F9" | "F10" | "F11" | "F12"
        ))
    {
        return Err("WINDOW_SHORTCUT_INVALID".into());
    }
    value.parse().map_err(|_| "WINDOW_SHORTCUT_INVALID".into())
}

fn replace_shortcut<T>(
    active: &mut Option<Shortcut>,
    next: Shortcut,
    register: impl FnOnce(Shortcut) -> Result<(), String>,
    save: impl FnOnce() -> Result<T, String>,
    unregister: impl Fn(Shortcut),
) -> Result<T, String> {
    if *active == Some(next) {
        return save();
    }
    register(next)?;
    let result = match save() {
        Ok(result) => result,
        Err(error) => {
            unregister(next);
            return Err(error);
        }
    };
    let previous = active.replace(next);
    ACTIVE_SHORTCUT_ID.store(u64::from(next.id()) + 1, Ordering::Release);
    if let Some(previous) = previous {
        unregister(previous);
    }
    Ok(result)
}

pub(crate) fn save_with_shortcut<R: Runtime, T>(
    app: &AppHandle<R>,
    requested: Option<&str>,
    save: impl FnOnce() -> Result<T, String>,
) -> Result<T, String> {
    let next = parse_window_shortcut(requested.unwrap_or(DEFAULT_WINDOW_SHORTCUT))?;
    let mut active = ACTIVE_SHORTCUT
        .lock()
        .map_err(|_| "WINDOW_SHORTCUT_UNAVAILABLE")?;
    if active.is_none() {
        let current = crate::preference_sync::snapshot()?;
        let current = current
            .settings
            .window_shortcut
            .as_deref()
            .unwrap_or(DEFAULT_WINDOW_SHORTCUT);
        if parse_window_shortcut(current).ok() == Some(next) {
            return save();
        }
    }
    change_shortcut(app, &mut active, next, save)
}

fn change_shortcut<R: Runtime, T>(
    app: &AppHandle<R>,
    active: &mut Option<Shortcut>,
    next: Shortcut,
    save: impl FnOnce() -> Result<T, String>,
) -> Result<T, String> {
    let shortcuts = app
        .try_state::<GlobalShortcut<R>>()
        .ok_or("WINDOW_SHORTCUT_UNAVAILABLE")?;
    replace_shortcut(
        active,
        next,
        |shortcut| {
            if shortcuts.is_registered(shortcut) {
                return Ok(());
            }
            shortcuts
                .register(shortcut)
                .map_err(|_| "WINDOW_SHORTCUT_UNAVAILABLE".into())
        },
        save,
        |shortcut| {
            if let Err(error) = shortcuts.unregister(shortcut) {
                log::warn!("Failed to unregister window shortcut: {error}");
            }
        },
    )
}

pub fn setup_shortcut<R: Runtime>(
    app: &AppHandle<R>,
) -> Result<(), tauri_plugin_global_shortcut::Error> {
    app.plugin(
        tauri_plugin_global_shortcut::Builder::new()
            .with_handler(|app, shortcut, event| {
                if should_handle_shortcut(
                    ACTIVE_SHORTCUT_ID.load(Ordering::Acquire),
                    shortcut,
                    event.state,
                ) {
                    toggle_main_window(app);
                }
            })
            .build(),
    )?;
    // Registration dispatches to the main thread, so it must not wait there.
    let app = app.clone();
    std::thread::spawn(move || {
        let result = (|| {
            let mut active = ACTIVE_SHORTCUT
                .lock()
                .map_err(|_| "WINDOW_SHORTCUT_UNAVAILABLE")?;
            let settings = crate::settings::get_settings()?;
            let next = parse_window_shortcut(
                settings
                    .window_shortcut
                    .as_deref()
                    .unwrap_or(DEFAULT_WINDOW_SHORTCUT),
            )?;
            change_shortcut(&app, &mut active, next, || Ok(()))
        })();
        if let Err(error) = result {
            log::warn!("Failed to register window shortcut: {error}");
        }
    });
    Ok(())
}

pub fn setup_tray<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    let settings = crate::settings::get_settings().unwrap_or_default();
    let (show_label, quit_label) = tray_labels(settings.ui_language.as_deref());
    let show = MenuItem::with_id(app, TRAY_SHOW_ID, show_label, true, None::<&str>)?;
    let quit = MenuItem::with_id(app, TRAY_QUIT_ID, quit_label, true, None::<&str>)?;
    let separator = PredefinedMenuItem::separator(app)?;
    let menu = Menu::with_items(app, &[&show, &separator, &quit])?;

    let mut builder = TrayIconBuilder::with_id(TRAY_ID)
        .tooltip("notebook")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            TRAY_SHOW_ID => show_main_window(app),
            TRAY_QUIT_ID => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main_window(tray.app_handle());
            }
        });

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    builder.build(app)?;
    TRAY_AVAILABLE.store(true, Ordering::Relaxed);
    Ok(())
}

pub fn tray_available() -> bool {
    TRAY_AVAILABLE.load(Ordering::Relaxed)
}

/// Keep the process alive in the tray when the main window is closed.
pub fn handle_window_event<R: Runtime>(window: &Window<R>, event: &WindowEvent) {
    if window.label() != "main" || !tray_available() {
        return;
    }
    if let WindowEvent::CloseRequested { api, .. } = event {
        api.prevent_close();
        let _ = window.hide();
    }
}

pub fn sync_autostart<R: Runtime>(app: &AppHandle<R>, enabled: Option<bool>) -> Result<(), String> {
    use tauri_plugin_autostart::ManagerExt;

    let Some(enabled) = enabled else {
        return Ok(());
    };
    let manager = app.autolaunch();
    let current = manager
        .is_enabled()
        .map_err(|error| format!("Failed to read launch-at-login state: {error}"))?;
    if enabled {
        manager
            .enable()
            .map_err(|error| format!("Failed to enable launch at login: {error}"))
    } else if current {
        manager
            .disable()
            .map_err(|error| format!("Failed to disable launch at login: {error}"))
    } else {
        Ok(())
    }
}

fn hide_main_window<R: Runtime>(app: &AppHandle<R>) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.hide();
    }
}

/// Hide again once the runtime has finished creating its initial window.
pub fn enforce_silent_start<R: Runtime>(app: &AppHandle<R>) {
    if should_hide_at_startup() {
        hide_main_window(app);
    }
}

pub fn should_hide_at_startup() -> bool {
    let settings = crate::settings::get_settings().unwrap_or_default();
    tray_available()
        && should_start_hidden(
            launched_at_login_from(&std::env::args().collect::<Vec<_>>()),
            settings.start_silently,
        )
}

pub fn apply_startup_window_visibility<R: Runtime>(app: &AppHandle<R>) {
    let settings = crate::settings::get_settings().unwrap_or_default();
    if let Err(error) = sync_autostart(app, settings.launch_at_login) {
        log::warn!("{error}");
    }

    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    if should_hide_at_startup() {
        let _ = window.hide();
    } else {
        let _ = window.show();
        let _ = window.set_focus();
    }
}

#[cfg(test)]
mod tests {
    use super::{
        launched_at_login_from, should_show_on_shortcut, should_start_hidden, tray_labels,
    };

    #[test]
    fn window_shortcut_validation_rejects_unsafe_or_malformed_combinations() {
        assert!(super::parse_window_shortcut("Alt+N").is_ok());
        assert!(super::parse_window_shortcut("Ctrl+Shift+N").is_ok());
        for value in ["N", "Alt", "Alt+N+M", "Alt+Alt+N", "Alt++N", "Alt+Escape"] {
            assert!(super::parse_window_shortcut(value).is_err(), "{value}");
        }
    }

    #[test]
    fn shortcut_change_keeps_old_binding_if_registration_or_save_fails() {
        use std::cell::RefCell;
        let old = super::parse_window_shortcut("Alt+N").unwrap();
        let new = super::parse_window_shortcut("Ctrl+N").unwrap();
        let mut active = Some(old);
        let removed = RefCell::new(Vec::new());
        let result = super::replace_shortcut(
            &mut active,
            new,
            |_| Err("occupied".into()),
            || Ok(()),
            |s| removed.borrow_mut().push(s),
        );
        assert!(result.is_err());
        assert_eq!(active, Some(old));
        assert!(removed.borrow().is_empty());
        let result = super::replace_shortcut(
            &mut active,
            new,
            |_| Ok(()),
            || Err::<(), _>("disk".into()),
            |s| removed.borrow_mut().push(s),
        );
        assert!(result.is_err());
        assert_eq!(active, Some(old));
        assert_eq!(*removed.borrow(), vec![new]);
        removed.borrow_mut().clear();
        let result = super::replace_shortcut(
            &mut active,
            new,
            |_| Ok(()),
            || Ok("saved"),
            |s| removed.borrow_mut().push(s),
        );
        assert_eq!(result.unwrap(), "saved");
        assert_eq!(active, Some(new));
        assert_eq!(*removed.borrow(), vec![old]);
    }

    #[test]
    fn shortcut_responds_only_to_the_active_key_press() {
        let shortcut = super::parse_window_shortcut("Alt+N").unwrap();
        let id = u64::from(shortcut.id()) + 1;
        assert!(super::should_handle_shortcut(
            id,
            &shortcut,
            super::ShortcutState::Pressed
        ));
        assert!(!super::should_handle_shortcut(
            id,
            &shortcut,
            super::ShortcutState::Released
        ));
        assert!(!super::should_handle_shortcut(
            0,
            &shortcut,
            super::ShortcutState::Pressed
        ));
    }

    #[test]
    fn shortcut_restores_hidden_or_minimized_window() {
        assert!(should_show_on_shortcut(false, false));
        assert!(should_show_on_shortcut(true, true));
        assert!(!should_show_on_shortcut(true, false));
    }

    #[test]
    fn detects_the_autostart_argument_only_when_present() {
        let args = vec!["notebook.exe".to_string(), "--autostart".to_string()];
        assert!(launched_at_login_from(&args));
        assert!(!launched_at_login_from(&["notebook.exe".to_string()]));
        assert!(!launched_at_login_from(&[
            "notebook.exe".to_string(),
            "--autostart=false".to_string()
        ]));
    }

    #[test]
    fn hides_on_login_only_when_silent_start_is_enabled() {
        assert!(should_start_hidden(true, Some(true)));
        assert!(!should_start_hidden(true, Some(false)));
        assert!(!should_start_hidden(true, None));
        assert!(!should_start_hidden(false, Some(true)));
    }

    #[test]
    fn localizes_tray_labels_for_chinese_ui_languages() {
        assert_eq!(
            tray_labels(Some("zh-CN")),
            ("显示 notebook", "退出 notebook")
        );
        assert_eq!(
            tray_labels(Some("zh-TW")),
            ("顯示 notebook", "結束 notebook")
        );
        assert_eq!(tray_labels(Some("en")).0, "Show notebook");
        assert_eq!(tray_labels(None).1, "Quit notebook");
    }
}
