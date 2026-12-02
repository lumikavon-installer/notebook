---
type: ADR
id: "0282"
status: active
date: 2026-10-23
title: "notebook desktop identity and explicit update configuration"
---

# notebook desktop identity and explicit update configuration

## Context

The notebook desktop distribution needs Chinese and English selection, its own
application identity, and no Alpha/Stable channel selector. The historical
Tolaria updater feeds must not install Tolaria over notebook.

## Decision

Use `notebook` for the desktop product, executable, window and installer names,
with `app.notebook.desktop` as its application identifier. Keep vault formats,
existing settings namespaces, storage keys and deep links compatible.

Offer System, Simplified Chinese and English. Save a language change immediately
without committing other settings drafts. Retain old translation catalogs so
existing stored language preferences remain readable.

Clear legacy desktop `release_channel` values on load and save. Check updates
only against explicitly configured updater endpoints, and register the native
updater plugin only when such an endpoint exists. Local installers do not create
signed updater artifacts. A future updater requires its own valid configuration
and signing key.

Map resource directories recursively, preserving relative paths. Flattened glob
mapping causes duplicate installed documentation filenames and fails MSI ICE30
validation.

This supersedes the desktop channel-selection parts of ADRs 0017, 0057 and 0066
for notebook. Mobile update policy is outside this change.

## Consequences

Existing notes and preferences stay compatible. Notebook cannot silently fall
back to the historical Tolaria update sources. Native startup works without
updater configuration. Windows NSIS and MSI bundles preserve the bundled
documentation hierarchy.

## Options considered

- **Explicit notebook update configuration** (chosen): prevents an old feed from
  replacing this distribution, and supports local builds without signing keys.
- **Retain the historical feeds with a new display name**: leaves updates able to
  replace notebook with a different product identity.
- **Rename storage namespaces and deep links together**: increases migration scope
  without helping the requested language or installer behavior.
