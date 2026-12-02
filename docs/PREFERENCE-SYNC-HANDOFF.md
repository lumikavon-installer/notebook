# Desktop preference sync — local handoff

Scope: local notebook implementation and verification only. No commit, push,
release, real vault, native credential or user-settings operation is authorized
or performed. Extensive pre-existing edits are retained.

The desktop imports the sibling `ai-config-sync` crate without modifying it.
`notebook/preferences` registers at startup; the bridge handles nonfatal manager
unavailability and retries. UI controls show status, last synchronization,
enabled state, per-app automatic participation, and manual synchronization.
The manager keeps ownership of global schedule policy.

The adapter exports exactly 15 typed portable fields. Provider metadata is
excluded because endpoints, headers and environment references can be sensitive.
Incoming callbacks validate, compare the portable digest and atomically merge
under the same cross-process file lock as ordinary saves. Unknown/local-only JSON
survives. The IPC settings snapshot has a full-settings revision; stale user
drafts are rejected and remain visible. Settings events refresh the runtime and
other windows without replacing an edited draft. Local saves notify the bridge
after releasing the mutation lock.

Regression tests were authored before the adapter/draft implementation. The first
frontend test run was blocked by an unusable pre-existing dependency installation
(missing Vitest entry point), so an executable failing baseline was unavailable.
Dependencies are restored with `CI=true pnpm install --frozen-lockfile --ignore-scripts`.

Verification results:

- Frontend: `pnpm exec vitest run --pool=threads --maxWorkers=1 --no-file-parallelism`
  for `PreferenceSyncSection.test.tsx`, `SettingsPanel.test.tsx`,
  `SettingsPanel.platformCapabilities.test.tsx`, `useSettings.test.ts`, and
  `useSettings.sync.test.ts`: **101 passed**. The default forks pool timed out
  before running tests; the single-worker threads run succeeded.
- After preserving the existing `saveSettings(): Promise<void>` API and exposing
  `saveSettingsWithResult` for the Settings panel, both hook test files were run
  again: **17 passed**. The panel uses the result to keep rejected drafts open.
- Scoped ESLint passed with zero warnings, including a follow-up on `App.tsx`
  and the final hook changes.
- Final `pnpm build` passed, including TypeScript checking and the Vite production
  build. Vite reported large-chunk warnings; no build error occurred.
- Windows Rust: a fresh native test target compiled and linked successfully.
  The unmodified test executable failed to load with `0xc0000139` because it
  imports Common Controls v6 (`TaskDialogIndirect`) without a test-executable
  manifest. Embedding a Common Controls v6 dependency with the Windows SDK
  `mt.exe` into the generated test binary allowed **all six adapter regressions
  to pass**, including successful local saves returning a fresh IPC revision.
  The final build used `cargo test --locked -j 2 preference_sync --lib --no-run`
  with `CARGO_TARGET_DIR=target/preference-sync-check`; the manifest was embedded
  again before executing the final binary with the `preference_sync` filter.
  The compiler reported 17 existing Windows test/import/dead-code warnings in
  unrelated modules; no integration compile warning was reported.
  This workaround changes only ignored test artifacts, not application sources
  or system DLLs. The normal Windows test-loader issue remains a baseline gate.

- Localization: two `pnpm l10n:translate` attempts before dependency restoration
  failed because `lara-cli` was unavailable. No external translation service was used.
  Copy was translated locally into every target catalog and the extra Belarusian
  Latin catalog. `pnpm l10n:validate` passed for 21 catalogs / 1337 English keys.
- WSL: Rust 1.90 and GTK 3 are installed; WebKitGTK 4.1 and JavaScriptCoreGTK 4.1
  are missing, so Linux native validation cannot run in the default distro.
- Initial Windows Rust check encountered cached Tauri permission paths pointing
  to the former `D:/Desktop/tolaria` location. Verification uses a fresh, task-local
  target directory to avoid deleting existing build artifacts.
- Rust formatting of the changed storage/command and new integration files passed;
  `git diff --check` passed for the implementation scope.
- Optional CodeScene, Codacy and Linear integrations were not run; this is the
  local handoff permitted by AGENTS.md. No analyzer score is claimed.
- Analytics: `preference_sync_manual`, with only categorical `result` values
  `success` / `failure`, behind the existing consent-aware analytics wrapper.
- Documentation: ADR 0285 plus minimal Architecture and Abstractions updates.
- Permissions: introducing Tauri application ACLs requires explicit compatibility
  permissions for existing commands. A static comparison checked all 122 handler
  entries against the compatibility and sync allowlists: no missing or extra
  entries. Sync access remains restricted to desktop windows; compatibility
  preserves existing local command access on all targets.
- Demo vault dirt check: clean before implementation verification.

Remaining release/native gates: full suite and coverage thresholds, native GUI
mouse/keyboard acceptance using disposable app settings and vaults, real
manager-to-notebook callback/restart acceptance across supported desktop OSes,
native vault/tray/autostart/installer acceptance, and normal release review.
No release readiness or native GUI acceptance is claimed by unit tests or builds.
