---
type: ADR
id: "0290"
title: "Strict single desktop instance"
status: active
date: 2026-11-17
supersedes: "0171"
---

## Context

The notebook desktop process remains resident in the tray. Starting another
instance must bring the existing window forward rather than starting another
set of background services.

## Decision

Register the single-instance plugin for every desktop launch, including legacy
vault-instance arguments. A later launch restores and focuses the main window.
Remove the action that opened a separate process for a vault. The existing
command returns an explicit error if invoked by an older renderer. Multiple note
windows within the application process are unaffected.

## Consequences

Vaults can still be switched in the main window, but cannot be opened in separate
application processes. This avoids sharing settings and synchronization state
across competing instances. Legacy vault arguments can select the vault when
starting the first process; a subsequent launch only focuses the existing window.
