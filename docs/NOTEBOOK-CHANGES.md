# notebook desktop

The desktop product, executable, window title and installer are named `notebook`.
Its application identifier is `app.notebook.desktop`. Existing vault formats,
storage keys and the legacy application-settings namespace stay compatible.

Settings offers System, 中文（简体） / Chinese and English / 英文. Selecting a
language saves only the language preference immediately and updates the interface
without restarting. The consented `ui_language_changed` event contains only the
language code. Existing translation catalogs remain available for stored language
preferences. The translation boundary applies the current notebook brand to
older catalog text.

Git connection and clone explanations, local-commit guidance, file-preview
fallbacks, external-rename notices and notebook AI-guidance summaries also use
the translation catalog for their product name. User-provided text is not
rewritten.

The desktop upgrade-channel selector is removed and old channel preferences are
cleared when settings are loaded or saved. The former Tolaria Alpha and Stable
feeds are removed. Update checks make no request unless a notebook update
endpoint is explicitly configured in the Tauri updater configuration. Local
installers do not require an updater signing key. The native updater plugin is
registered only when an endpoint is present, so an unconfigured local build
starts normally. Resource directory mappings retain the documentation hierarchy
in both Windows installer formats. See ADR 0282.

The launcher icon is the two-line NOTE text mark. The light and dark sources
are `src-tauri/icons/icon-source.svg` and `icon-source-dark.svg`; desktop,
installer, PWA, site and mobile icons use the same design. Runtime vault tinting
changes its accent underline without recoloring the text. See ADR 0288.

notebook keeps running in the system tray. Closing the main window hides it, the
tray icon matches the window/taskbar NOTE icon (including theme and vault tint),
and the tray menu provides Show and Quit. Settings add **Launch at login** and
**Start silently**; the login entry is synchronized with the operating system,
and silent start applies only to login launches. See ADR 0284.

The configurable global shortcut (Alt+N by default) toggles the main window. Desktop launches use one process; a new launch
shows the existing main window. The last normal window geometry and maximized
state are restored. Desktop chrome uses custom controls, drag and resize handles.
Settings use horizontal tabs, and the note-list presentation is saved per vault.

The `notebook-cli` launcher starts or shows the application. DEB/RPM packages
map it to `/usr/local/bin`; the per-machine Windows installer installs a
guarded `System32\notebook-cli.cmd` shim and removes it only when ownership
still matches. See ADR 0292.

## Local Windows verification

Use `pnpm build`, `pnpm lint`, focused Vitest regressions, the frontend coverage
suite and `cargo test --manifest-path src-tauri/Cargo.toml`. Build installers with
`pnpm tauri build --bundles nsis,msi`. Outputs are under
`src-tauri/target/release/bundle/`.

CodeScene, Codacy and Linear are optional integrations under the repository
owner’s direction. Their unavailable results are not reported as passing.

The 2026-10-23 Windows installers and their verification results are recorded in
[NOTEBOOK-VERIFICATION.md](./NOTEBOOK-VERIFICATION.md). The local build and the
requested language paths passed; the full repository release gate did not pass.
