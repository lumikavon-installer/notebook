---
type: ADR
id: "0286"
title: "Global shortcut for the tray window"
status: active
date: 2026-11-17
---

## Context

The tray-resident notebook window needs a keyboard shortcut that works while the
application is hidden or another application has focus.

## Decision

Use the Tauri global shortcut plugin to register Alt+N on desktop. A press restores
a hidden or minimized main window; otherwise it hides the window when a tray is
available. Registration failure is logged and does not prevent startup. The
shortcut is currently fixed rather than configurable.

## Consequences

Shortcut availability depends on the operating system, desktop environment and
other applications' bindings. If registration fails, the tray remains the route
to the window. Without a tray the shortcut does not hide a visible window.
