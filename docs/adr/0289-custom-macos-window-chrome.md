---
type: ADR
id: "0289"
title: "Custom desktop window chrome on macOS"
status: active
date: 2026-11-17
supersedes: "0079"
---

## Context

The desktop application uses its own titlebar and window controls on Windows and
Linux. The same desktop window behavior is required on macOS.

## Decision

Use the shared desktop titlebar, drag region, window controls and resize handles
on macOS desktop as well. The main native window disables decorations and the
content does not reserve space for native traffic lights. Mobile windows retain
their existing behavior. The macOS application menu remains available.

## Consequences

Native macOS validation must cover dragging, all resize edges, minimizing,
maximizing, close-to-tray, fullscreen and secondary windows. Browser tests alone
cannot validate the native window manager behavior.
