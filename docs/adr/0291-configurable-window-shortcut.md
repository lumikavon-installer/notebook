---
type: ADR
id: "0291"
title: "Configurable global window shortcut"
status: active
date: 2026-11-17
supersedes: "0286"
---

## Context

Alt+N is a useful default for the tray window but may already be reserved by
another application or the desktop environment.

## Decision

Keep the global shortcut plugin and default Alt+N. Settings accepts a local
modifier-and-key combination and keeps it out of portable preference sync.
Register a new shortcut before saving it; if registration or saving fails,
retain the previous shortcut and the settings draft. Only the current shortcut's
press event toggles the main window. If no tray exists, a visible window is not
hidden by the shortcut.

## Consequences

The available key combinations depend on the operating system. Native validation
must cover initial registration, a changed shortcut, conflicts, and restart.
