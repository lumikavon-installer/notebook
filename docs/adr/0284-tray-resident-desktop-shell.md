---
type: ADR
id: "0284"
status: active
date: 2026-10-24
title: "Tray-resident desktop shell with launch at login"
---

# Tray-resident desktop shell with launch at login

## Context

notebook closes completely when its main window closes, so background vault work
stops and users cannot reopen the app from the notification area. The desktop
distribution also has no way to start with the operating system, and users who
launch it at login usually do not want the main window to steal focus.

## Decision

Create a native tray icon from the same bundled cloud icon used by the window and
taskbar, and tint it with the same vault accent whenever the app icon changes.
The tray menu offers Show and Quit, and a left click shows the window. Closing the
main window hides it and keeps the process running in the tray; quitting from the
tray exits normally. If the platform cannot create a tray, the app keeps the
default window close behavior instead of hiding with no way back.

Use `tauri-plugin-autostart` for login registration. Settings expose **Launch at
login** and **Start silently**. The launch-at-login preference is stored in
installation settings and synchronized to the operating system at startup and
whenever settings are saved, so the OS entry and the saved preference cannot drift
silently. Login launches pass `--autostart`; start-silently hides the main window
only for those launches. Manual launches always show the window, and the tray
remains available to reopen a hidden window.

## Consequences

The app can keep its vault watchers and background work alive while no window is
visible. Closing the window no longer quits, so Quit lives in the tray menu and
the native app menu. Silent start never hides an interactive manual launch.
Platforms without tray support fall back to normal window-close behavior and
still honor launch at login.

## Options considered

- **Tray plus explicit login registration** (chosen): matches how desktop note
  apps behave and keeps the preference inspectable in settings.
- **Close to tray without a tray fallback**: risks a running process the user
  cannot reach on platforms without notification-area support.
- **Hide whenever the app starts**: surprises users who launched it manually.
- **Registry/LaunchAgent code per platform**: duplicates a maintained plugin and
  multiplies platform-specific test surface.
