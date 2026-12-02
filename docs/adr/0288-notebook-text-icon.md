---
type: ADR
id: "0288"
title: "NOTE text icon for notebook"
status: active
date: 2026-11-17
supersedes: "0283"
---

## Context

The notebook identity needs the same recognizable text mark in desktop windows,
the tray, installers, and other application launch surfaces.

## Decision

Use the two-line NOTE mark from `src-tauri/icons/icon-source.svg`, with a dark
variant in `icon-source-dark.svg`. Desktop, installer, PWA, site and mobile icon
assets use the same design. The workspace accent changes the colored underline;
the neutral text and background remain legible when that accent changes.

## Consequences

Generated platform assets must be regenerated when the source changes. Native
tray, window and installer appearance still requires platform-specific visual QA.
