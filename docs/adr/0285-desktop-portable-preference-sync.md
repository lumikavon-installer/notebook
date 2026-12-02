---
type: ADR
id: "0285"
title: "Desktop portable preferences through AI Config Manager"
status: active
date: 2026-11-14
---

## Context

The desktop app needs self-registration and manual or automatic preference sync
initiated from either notebook or AI Config Manager. Copying settings files would
also transfer local credentials, device choices and conversations, and a remote
update could race an open Settings draft.

## Decision

Use the sibling `ai-config-sync` crate by relative Cargo path on desktop only,
following `../ai-config-manager/docs/application-integration.md`. Register
`app_id=notebook`, `config_id=preferences`. The manager owns remote encryption,
scheduling and participation choices; the bridge owns callback transport,
registration retry and sync metadata. An unavailable manager never prevents startup.

Export exactly these optional typed fields: `theme_mode`, `ui_language`,
`date_display_format`, `note_width_mode`, `sidebar_type_pluralization_enabled`,
`initial_h1_auto_rename_enabled`, `auto_advance_inbox_after_organize`,
`hide_gitignored_files`, `all_notes_show_pdfs`, `all_notes_show_images`,
`all_notes_show_unsupported`, `multi_workspace_enabled`, `ai_features_enabled`,
`default_ai_agent`, `default_ai_target`. Validate values against the app's existing
normalizers; target IDs must have a recognized safe agent/model identifier shape.
Omit provider metadata because endpoints and environment references may be private.

Use one cross-process `fs2` file lock for ordinary settings saves and callbacks.
Persist by staging, flushing and atomically replacing the app-selected preferred
settings path. Callback writes compare the portable digest under the lock and
merge only portable fields into the current raw JSON. User saves compare an
IPC-only digest of the complete settings JSON, preserving unknown fields and
rejecting stale drafts. Invoke `local_changed` after successful local saves and
after releasing the file lock. Remote writes emit a payload-free settings event;
the frontend reloads current settings while retaining edited drafts and revisions.

## Consequences

No vault, credential, telemetry consent, Git activation, updater policy, OS
autostart or conversation is synchronized. UI controls expose manager state,
registration, manual synchronization, enabled state and per-app automatic
participation; global schedule policy stays with the manager. A stale draft must
be reopened and reconciled rather than overwriting remotely applied settings.
The relative dependency requires the sibling manager checkout during compilation.
Introducing application ACLs requires explicitly retaining the pre-existing
application commands for local windows on all targets. A separate compatibility
capability preserves that surface; only desktop windows receive sync permissions.
Native callback transport and full application acceptance remain separate from
disposable adapter tests and frontend tests.
