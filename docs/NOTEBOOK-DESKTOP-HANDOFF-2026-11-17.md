# notebook desktop work — 2026-11-17

This earlier checkpoint is superseded by [the continuation handoff](./NOTEBOOK-DESKTOP-CONTINUATION.md).

This is an incomplete local handoff, not a release record. Existing uncommitted
notebook changes were retained. The checkout is 305 commits behind its configured
Tolaria upstream; no commit or push was made.

The desktop shell now registers Alt+N as a global shortcut to restore the main
window or hide it when the tray is available. Shortcut registration failure is
nonfatal. The shortcut is fixed and has not been verified with native keyboard QA.
The ai-config-sync path now points at the actual sibling `2-ai-config-manager`
checkout. It still requires that sibling at build time. The prior Cargo lockfile
was recovered from the local snapshot after a full re-resolution, then only the
shortcut plugin's six dependencies were added. See ADR 0286.

Windows compilation with the pinned global-shortcut 2.3.1 succeeded. All four
desktop shell tests passed from a copy of that test executable with the Common
Controls manifest embedded. `rustfmt --check` passed for desktop_shell.rs;
the whole-repository format check reported existing ordering differences in
commands/mod.rs and lib.rs. The initial frontend tests failed because the local
dependency installation was incomplete; `pnpm install --frozen-lockfile
--ignore-scripts` restored it, and the two window/view-mode test files passed
all 11 tests. WSL lacks
WebKitGTK 4.1. Demo-vault dirt check was clean.

The requested CLI and system installation, NOTE icon set, horizontal Settings
tabs, list/grid mode persistence, strict single-instance behavior, full config and
YAML synchronization, and native acceptance remain unfinished. Existing code
already includes tray/autostart, window geometry, context-menu handling and custom
Windows/Linux chrome, but these have not been accepted against the full request.
The existing manager bridge intentionally exports only 15 portable preferences;
it does not synchronize the requested YAML. The macOS chrome is still native.

CodeScene, Codacy and Linear were not run. No new UI copy was added, so no
translation was needed. No analytics event was added for the window shortcut.
Full suites, coverage, packaging, native QA and release gates remain outstanding.
