---
type: ADR
id: "0292"
title: "Windows System32 CLI shim ownership"
status: active
date: 2026-11-21
supersedes: "0287"
---

## Context

The Windows per-machine installer exposes `notebook-cli` through the system
`System32` directory while preserving files installed by other products. The
application directory contains the canonical `notebook-cli-system32.cmd`
payload and the installer must remain safe across first install, upgrade,
registry-write failure, and uninstall.

## Decision

The Windows NSIS hook installs the shim as `System32\notebook-cli.cmd` only
when the existing file is absent or byte-for-byte equal to the previously
owned shim. HKLM `SOFTWARE\notebook\CLI\InstallDir` records ownership in the
64-bit registry view. If ownership registration fails, an unchanged prior
shim is restored; a newly installed shim is removed only after it is compared
with this install's payload. Uninstall removes the System32 file and marker
only when the marker points to the current installation and the file still
matches its application-directory owner copy.

## Options considered

- **Installer-owned System32 shim** (chosen): makes `notebook-cli` available
  from the existing Windows system path while preserving foreign files.
- Per-user PATH modification: avoids elevation but does not satisfy the
  requested machine-wide command and creates PATH ownership complexity.
- Application-directory launcher only: simplest, but requires users to locate
  the install directory or add their own PATH entry.

## Consequences

The Windows bundle requires per-machine installation and elevation for the
System32 copy. The application-directory launcher remains the canonical
payload and the Linux DEB/RPM mapping remains `/usr/local/bin/notebook-cli`.
Source tests and NSIS compilation do not replace an authorized interactive
Windows acceptance run covering install, upgrade, UAC cancellation, and
uninstall.
