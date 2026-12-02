---
type: ADR
id: "0287"
status: active
date: 2026-11-17
title: "notebook command-line launcher distribution"
---

# notebook command-line launcher distribution

## Context

Desktop users need a command to start notebook or show its existing window. The
application already uses a single-instance handler that restores the window.
System directories may contain files owned by other packages or applications.

## Decision

Ship a small launcher with `show`, `--help`, and `--version`. The Debian and
RPM packages own `/usr/local/bin/notebook-cli` and remove it through the package
manager. The launcher resolves `notebook` on PATH; it does not modify vaults or
introduce another IPC protocol. This location follows the requested system-wide
CLI path and requires permission to install the package.

The Windows bundle includes `notebook-cli.cmd` beside `notebook.exe` for direct
invocation. Global System32 integration is not yet implemented: existing files,
per-user installation, elevation, upgrades, uninstall ownership, and arbitrary
installation paths need a verified installer design. AppImage and macOS do not
yet install a global CLI. Bundling and installation are not equivalent for
these formats.

## Consequences

The Linux command follows package installation and removal without custom
privileged scripts. The Windows launcher can be run from its installation path,
but is not automatically on PATH. The CLI version literals must be updated with
the application version; the focused test detects divergence.
