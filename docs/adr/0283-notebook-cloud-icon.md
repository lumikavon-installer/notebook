---
type: ADR
id: "0283"
status: active
date: 2026-10-23
title: "notebook cloud app icon"
---

# notebook cloud app icon

## Context

The notebook desktop distribution inherited Tolaria's blue droplet launcher
asset. The product now uses a teal cloud as its brand mark, and every launcher
surface (Windows, macOS, iOS, Android, PWA and the in-app window icon) must show
the same mark. The runtime vault-accent tint also assumed a blue-only asset.

## Decision

Use one source cloud silhouette with a teal gradient on a soft mint tile for the
light icon, and a brighter teal cloud on a near-black tile for the dark icon.
`src-tauri/icons/icon-source.svg` and `icon-source-dark.svg` are the light and
dark sources; `pnpm tauri icon src-tauri/icons/icon-source.png` produces the
platform icon set. PWA assets use the same cloud, with a reduced scale and
full-bleed background for `maskable` icons. The Expo launcher assets reuse the
same cloud with opaque full-bleed backgrounds.

Runtime vault-accent tinting identifies an accent pixel by chroma rather than by
blue dominance, so the teal cloud is tinted per vault on macOS and Windows while
neutral backgrounds and shadows stay untouched.

## Consequences

All packaged platforms present one recognizable notebook mark. Changing the
brand mark now requires regenerating the platform icon set, the PWA assets and
the Expo launcher assets from the two SVG sources. Existing vault colors keep
their established tints, and the fallback tint remains the contract default.

## Options considered

- **One source cloud, generated per platform** (chosen): keeps every launcher
  consistent and makes future edits a single asset change.
- **Keep the droplet and recolor it**: would preserve the inherited Tolaria
  identity that the notebook rename replaced.
- **Hand-edit each platform icon**: risks size and masking drift between stores.
