# notebook desktop continuation — local handoff

This is not a release record. The user removed `config.yaml` synchronization from
scope. The existing AI Config Manager integration synchronizes 15 explicitly
allowed portable preferences; it does not synchronize vaults, local paths,
credentials, OS launch settings or `config.yaml`.

The desktop uses notebook/笔记本 naming, a shared NOTE icon, tray residency,
launch-at-login and silent-start preferences, close-to-tray and a configurable
global show/hide shortcut (default Alt+N). It uses one application process,
custom titlebar controls and resize regions on desktop platforms, and restores
the normal frame and maximized state. The separate-vault-process action is
removed; in-process note windows remain. Settings use horizontal tabs and the
note list saves its list/grid preference per vault. Native context menus are
suppressed while preserving application and whiteboard context menus.

`notebook-cli` implements show/help/version. DEB/RPM configuration maps the
launcher to `/usr/local/bin/notebook-cli`; actual Linux package installation is
not yet verified. The per-machine Windows bundle installs the staged
`notebook-cli-system32.cmd` as `System32\notebook-cli.cmd` and records an HKLM
owner marker. Existing foreign files are preserved; owned upgrades and owner
marker failures use the guarded rollback path. AppImage/macOS global CLI
installation is not implemented.

Verification:

- `pnpm build`, `pnpm lint`, `pnpm exec tsc --noEmit`, and
  `pnpm l10n:validate` passed. Localization validation covered 21 catalogs and
  1,340 English keys. `pnpm l10n:translate` and its retry failed for missing
  Lara credentials; added strings were translated locally without service review.
- Eight focused frontend files passed 117 tests. Other focused checks covered
  StatusBar (70), window chrome/platform (14), note-list presentation and
  selection (14), plus context menu and translated native title. Counts overlap.
- Chromium Playwright language-switch and list/grid reload tests passed. The
  settings panel height was stabilized after a real tab click exposed a close
  caused by layout movement. Initial server startup and selector attempts failed
  before those fixes. No manual visual review was performed: aibrowser tools and
  the Computer Use access interface were unavailable.
- Windows Rust test build passed. A copy of the test binary with the Common
  Controls manifest embedded passed 40 focused shell, window-state, preference,
  icon and single-instance helper tests. The normal test executable has the
  existing Windows manifest loader problem. Actual global shortcut registration,
  real single-instance startup and native window/tray behavior were not tested.
- WSL OpenEuler passed all 11 shared `ai-config-sync` tests, including Unix
  socket registration retry, concurrent updates, actual manager callbacks and
  Git roundtrip with synthetic data. Six notebook preference adapter tests also
  passed on Windows. WSL desktop builds remain blocked by missing WebKitGTK 4.1.
- WSL CLI launcher test and the Windows/packaging-mapping Node tests passed;
  the current hook also asserts the owner-marker rollback labels.
  Windows x64 debug NSIS and MSI bundles were built after `pnpm build`; the
  Tauri build override skipped regenerating frontend and bundled documentation.
  The current isolated NSIS archive contains the application-directory launcher
  and System32 shim hook. The executable and NSIS setup icons were extracted and
  visually checked as NOTE. The package is unsigned. Interactive install,
  upgrade, UAC-cancel and uninstall behavior remains pending native acceptance.
- No full frontend or Rust coverage run, full release suite, macOS/Linux native
  QA or distribution install/uninstall QA was performed. CodeScene, Codacy and
  Linear were not run. Demo vault status was clean after QA.

Debug bundle locations and SHA-256:

- `target/preference-sync-check/debug/bundle/nsis/notebook_0.1.0_x64-setup.exe`:
  `2286958A56EBAF229254DFDA632FBFD0ACC034F4CCC66713F7B8E4FCC77C04F1`
- `target/preference-sync-check/debug/bundle/msi/notebook_0.1.0_x64_en-US.msi`:
  `AEDAA22C2BC6A86D0BCA7F432F8C78FE5622AB5BF1DC14B3C564D5641F006691`

Analytics: `note_list_presentation_changed` records list/grid mode;
`window_shortcut_changed` records no shortcut content. No separate event was
added for branding, window chrome or the context-menu fix. ADRs 0287–0292 and
Architecture/Abstractions/NOTEBOOK-CHANGES were added or updated. The root
`target/` directory is ignored by ESLint because the local isolated Cargo test
target contains generated JavaScript.

The initial workspace had many uncommitted changes and was 305 commits behind
its configured Tolaria upstream. No commit or push was made. The newly created
`src-tauri/cli/notebook-cli` is staged solely to preserve its executable bit;
other work remains in the working tree. No real system installation, registry
change, user vault or cloud publication was performed.
