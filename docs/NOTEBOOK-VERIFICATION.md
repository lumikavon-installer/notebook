# notebook Windows verification — 2026-10-23

This is the local release record for the Chinese/English switch, removal of the
desktop upgrade-channel selector, and notebook desktop identity. Local Windows
compilation, both installer formats and the requested mouse-driven language
paths passed. **The full repository release gate is fail.** No commit, push or
remote publication was performed.

## Implementation

- Settings offers System, 中文（简体） / Chinese and English / 英文. Selecting a
  language saves it immediately, updates the interface and preserves other
  unsaved settings drafts. Existing saved locale values remain compatible.
- Desktop settings clear the legacy `release_channel` preference on load/save.
  The channel selector and the historical Alpha/Stable update feeds are removed.
  The updater plugin is installed only with an explicit endpoint, fixing startup
  without updater configuration.
- Desktop product, executable, window title, installer and PWA metadata use
  notebook. The app identifier is `app.notebook.desktop`. Vault data, existing
  storage namespaces and legacy deep links remain compatible.
- Remaining product-name explanations in Git dialogs, file previews, rename
  notices and AI-guidance summaries use the translation catalog.
- Resource directory mappings preserve nested documentation files in NSIS/MSI,
  fixing the duplicate-file MSI ICE30 error.
- The launcher icon is a teal cloud on a soft mint tile. Light/dark SVG sources
  generate the Windows, macOS, iOS, Android, PWA, site and Expo assets. Runtime
  vault tinting now detects the accent by chroma. See ADR 0283.
- notebook is tray-resident: the tray uses the same cloud icon (theme and vault
  tint), closing the window hides it, and Quit lives in the tray menu. Settings
  add Launch at login and Start silently, synchronized with the OS login entry.
  See ADR 0284.

## Final artifacts

Paths are relative to the repository. Both packages are Windows x64, version
0.1.0, and have Authenticode status **NotSigned**. This build includes the
teal-cloud launcher icon.

| Artifact | Bytes | Build time (machine local) | SHA256 |
| --- | ---: | --- | --- |
| `src-tauri/target/release/bundle/nsis/notebook_0.1.0_x64-setup.exe` | 15,781,038 | 2026-10-24 09:24:07 | `0531ECB3DC3472222F2E3D4F1FC52567A018DFCF6408E5E86B98079EDEE9CC54` |
| `src-tauri/target/release/bundle/msi/notebook_0.1.0_x64_en-US.msi` | 19,021,824 | 2026-10-24 09:24:22 | `7AD1DF75C5DD75BD1D5D2C08B398DB57A0880BC76D49D374388AD87F5CC57787` |

`src-tauri/target/release/bundle/SHA256SUMS.txt` contains the checksums. Executable
ProductName and FileDescription are notebook; ProductVersion is 0.1.0.

The final command was:

```powershell
pnpm tauri build --ci --bundles nsis,msi --config "$env:LOCALAPPDATA/Temp/opencode/notebook-final-build.json"
```

The temporary override contains only
`{"build":{"beforeBuildCommand":"pnpm build && pnpm bundle-mcp"}}`. It retains
the checked-in agent documentation rather than regenerating unrelated docs.
The final build passed. Existing large-JavaScript-chunk, MCP CJS/import.meta and
Windows unused-code warnings remain.

NSIS extraction with 7-Zip passed. MSI administrative extraction with
`msiexec /a ... /qn TARGETDIR=...` returned 0. Both contain separate
`agent-docs/index.md` (3,673 bytes) and `agent-docs/pages/index.md` (54 bytes),
and the notebook executable (36,164,096 bytes). This verifies package contents;
the final NSIS package was then installed into the per-user installation and
launched, showing a `notebook` window.

Icon verification: `pnpm tauri icon src-tauri/icons/icon-source.png` regenerated
the Windows `.ico`, macOS `.icns`, iOS/Android sets and `src-tauri/gen/apple`
assets from the final cloud source. Extracting the icon resource from both the
release executable and the installed executable shows the teal cloud. The Expo
launcher icons were regenerated as opaque 1024px light/dark variants (alpha
mean 1.0). PWA icons, the maskable variants, the site logo/favicon and the
favicon SVG use the same cloud. The runtime app-icon unit tests pass, including
the chroma-based accent recoloring.

## QA and checks

| Check | Result and evidence |
| --- | --- |
| Frontend production build | Passed as part of the final Tauri build. |
| `pnpm lint` | Passed with zero lint warnings. |
| `pnpm exec tsc --noEmit` | Passed after the final source changes. |
| `cargo fmt --manifest-path src-tauri/Cargo.toml -- --check` | Passed. |
| `git diff --check` | Passed. |
| Settings/i18n/update/consent regressions | 7 files, 133 tests passed in the final focused run. |
| Git/preview/rename/AI-guidance regressions | 8 files, 89 tests passed; after two additional language regressions, the affected 2 files passed all 10 tests. Counts overlap and are not added together. |
| Chromium language regression | `pnpm exec playwright test tests/smoke/release-channel-settings.spec.ts --project=chromium --retries=0`: 1 passed. Checks title, language switch, `html.lang`, reopening settings and absence of the channel selector. |
| Native Windows mouse QA | Final executable extracted from NSIS opened the isolated fixture vault. Clicked Settings → Appearance → Chinese. Menus, sidebar and settings changed immediately. Disk preference read back as `zh-CN`. Closed and relaunched: Chinese menus/sidebar and selected language remained. Clicked English: interface changed and disk preference read back as `en`. No upgrade channel appeared. |
| Native shortcut QA | The automation attempt for Ctrl+, did not produce a verified settings-open state; the alternative named comma key was unsupported by the driver. Mouse path passed. No shortcut implementation was changed. |
| Tray and silent start | Isolated release build with `start_silently=true` and `--autostart`: process stayed alive with the `Tauri Window` hidden; the tray window class `tray_icon_app` existed. A normal launch showed the window. |
| Close to tray and reopen | Closing the visible window kept the process alive and hid the `Tauri Window`; launching the app again exited the second process and re-showed the existing window. |
| Launch at login | With `launch_at_login=true`, the app wrote `HKCU\Software\Microsoft\Windows\CurrentVersion\Run\notebook` with `--autostart`. Setting it to false and restarting removed the entry. |
| Rust desktop shell | `desktop_shell` unit tests: autostart argument, silent-start decision and tray labels passed. |
| Rust startup/updater/settings | Manifest-enabled temporary test copy: 11 startup, 2 updater and 42 settings tests passed in the final focused run. |
| Rust Git integration | Temporary test copy: `git_add_remote_ignores_name_only_origin_config` passed. |
| Localization validation | `pnpm l10n:validate`: 21 catalogs validated against 1,325 English keys. |
| Localization service | `pnpm l10n:translate` and one retry failed because `LARA_ACCESS_KEY_ID` and `LARA_ACCESS_KEY_SECRET` are missing. New strings were translated manually in all catalogs and validated. The external translation service did not pass. |

Native QA used an owned disposable vault/config under
`%LOCALAPPDATA%/Temp/opencode/notebook-native-qa/`, with isolated
`XDG_CONFIG_HOME`, `APPDATA` and `LOCALAPPDATA`. Screenshots are
`final-settings-zh.png`, `final-restart-zh.png` and `final-settings-en.png` there.
The original user Tolaria process and vault were left untouched.

Direct execution of the Rust test executable encountered Windows
`0xc0000139` before tests started. The focused results above used a temporary
copy with the application's Common Controls manifest embedded; the packaged
application binary was not modified by that workaround.

## Remaining release checks

- The latest full frontend coverage run reported 589 files passed, 3 failed;
  5,723 tests passed, 10 failed, 1 skipped. Coverage: statements 85.33%, branches
  76.24%, functions 87.69%, lines 88.87%. Coverage exceeds the frontend threshold,
  but the command exited 1 because tests failed. This run predates the last
  product-copy additions, which have focused validation above.
- Its failures were 3 `App.navigation` tests, 1 `App` note-window test and 6
  `tableLineBreaks` tests. A focused rerun of both App suites produced 22 passed
  and 1 failed: Escape in Neighborhood mode still timed out. The table fixture
  failures compare LF serializer output with CRLF checkout contents. No broad
  suite pass is claimed from those focused reruns.
- The earlier full Rust temporary-copy run reported 1,114 passed and 21 failed,
  involving Windows paths, CRLF fixtures, executable discovery, golden fixtures
  and Git detection timeouts. Only the relevant focused suites were rerun.
- The earlier server run reported 550 passed, 47 failed and 2 skipped, mostly
  CRLF differences; Linux AppImage script tests reported 20 passed and 4 failed
  in this Windows environment.
- `cargo llvm-cov --version` fails with `no such command: llvm-cov`.
  Rust line coverage was not measured and the 85% gate is unverified.
- The full curated core Playwright suite was not rerun at final packaging.
  macOS/Linux native QA and non-Windows packages were outside this Windows run.

Frontend coverage artifacts remain under
`%LOCALAPPDATA%/Temp/tolaria-vitest-coverage/39652/`. The final build log is
`sh_16a9ae9560016pI1myWAACdD25.out` under the session's OpenCode shell logs, with
a copy in `%LOCALAPPDATA%/Temp/opencode/notebook-final-evidence/`.

## Repository handoff

- CodeScene: optional integration not run; no score is claimed.
- Codacy: no completed local/dashboard scan; optional integration not reported
  as passing. Local lint/type checks and focused behavioral checks passed.
- Linear: no issue was required for this direct request; this file is the local
  handoff and release record.
- PostHog: `ui_language_changed` records only the selected language code through
  the existing consent boundary. Branding/channel removal adds no separate event
  because those changes introduce no additional meaningful user action.
- Refactoring: obsolete desktop channel/feed logic removed; no code-health
  integration gate is asserted.
- ADR: new 0282. Architecture, abstractions and NOTEBOOK-CHANGES documentation
  updated. Existing ADRs were not edited.
- Demo vault hygiene: `git status --short -- demo-vault demo-vault-v2` is empty.
  Bundled agent docs have no generated diff.
- Cleanup: isolated notebook QA processes and task Vite process closed;
  `agent-browser --session notebook-qa close` succeeded.
- Source changes remain in the working tree. Repository policy requires the
  full suite and coverage gates before a verified push to main; the failures
  and missing Rust coverage above prevent that claim. No hook was bypassed.
