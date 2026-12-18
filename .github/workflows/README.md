# CI/CD Setup

## Notebook

`notebook.yml` runs frontend, browser, and Rust checks on `main` pushes, pull requests, and Notebook release tags. The Notebook repository uses this workflow in place of the inherited Tolaria release and Pages workflows.

Push a `notebook-vX.Y.Z` tag to publish a release. The version must match `package.json`, `src-tauri/Cargo.toml`, and `src-tauri/tauri.conf.json`. Supply release notes in `release-notes/<tag>.md`. After validation, GitHub Actions builds the Windows x64 NSIS installer, Linux x64 Debian and RPM packages, and macOS disk images for Apple Silicon and Intel. The publish job attaches the installers and SHA-256 checksums to the tag's GitHub Release.

The workflow uses GitHub's job token. The preference sync crate comes from a pinned revision of the public AI Config Manager repository. Windows installers are unsigned, and macOS installers use ad hoc signing. Run `pnpm codacy:gate` for an optional Codacy scan, or set `NOTEBOOK_CODACY_GATE=1` to run it from the pre-push hook. The Tolaria settings below are for the inherited workflows.

## GitHub Actions Workflow

Il workflow `ci.yml` esegue i seguenti check automatici:

### 1. Tests
- Frontend: `pnpm test`
- Rust backend: `cargo test`

### 2. Test Coverage
- Frontend: vitest con coverage reporting
- Upload automatico su Codecov dai report LCOV frontend + Rust
- Threshold configurabile in `vitest.config.ts`

### 3. Code Health (CodeScene)
- Delta analysis su ogni PR e su `workflow_dispatch`
- Fail se il code health diminuisce
- Richiede secrets configurati (vedi sotto)

### 4. Documentation Check
- Verifica che se cambia codice in `src/` o `src-tauri/`, anche `docs/` viene aggiornato
- **Warning only** — non blocca il merge, solo un reminder
- Skip con `[skip docs]` nel commit message
- Aggiorna docs solo se la modifica invalida architettura/astrazioni/design già documentati

### 5. Lint & Format
- ESLint per frontend
- Clippy + rustfmt per Rust

## Setup Required

### CodeScene Secrets
Aggiungi questi secrets nel repository GitHub (Settings → Secrets → Actions):

```
CODESCENE_TOKEN=<your-codescene-pat>
CODESCENE_PROJECT_ID=<your-project-id>
```

Il PAT di CodeScene è lo stesso che usi localmente (~/.codescene/token).
Il project ID lo trovi nella dashboard CodeScene.

### Codecov Setup
- Installa/attiva il repo in Codecov una volta sola tramite GitHub App / import del repository.
- Nessun `CODECOV_TOKEN` richiesto in GitHub Actions: `ci.yml` usa OIDC (`id-token: write` + `use_oidc: true`).
- Il workflow carica `coverage/lcov.info` (Vitest) e `coverage/rust.lcov` (cargo-llvm-cov).
- L'action Codecov resta con integrity validation attiva. Se Codecov ruota la chiave GPG del CLI, aggiorna il pin dell'action invece di usare `skip_validation`.

### Windows Authenticode Secrets For Release Builds
Windows alpha e stable release builds usano sempre le firme Tauri updater. Se i secret Authenticode sono presenti, il workflow firma anche gli installer Windows e verifica le firme; se mancano, emette un warning e pubblica gli artifact Windows senza Authenticode finche' il certificato non e' pronto.

```
WINDOWS_CODE_SIGNING_CERTIFICATE=<base64-encoded pfx>
WINDOWS_CODE_SIGNING_CERTIFICATE_PASSWORD=<pfx password>
```

Opzionale:

```
WINDOWS_CODE_SIGNING_CERTIFICATE_THUMBPRINT=<expected thumbprint>
WINDOWS_CODE_SIGNING_TIMESTAMP_URL=https://timestamp.digicert.com
```

Il certificato deve essere un certificato di code signing trusted; un certificato self-signed non e' adatto per i release artifact pubblici.

### Coverage Thresholds
Configura in `vitest.config.ts`:

```typescript
export default defineConfig({
  test: {
    coverage: {
      lines: 80,
      functions: 80,
      branches: 80,
      statements: 80,
      // Fail CI se sotto threshold
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 80,
        statements: 80
      }
    }
  }
})
```

## Local Testing

Prima di pushare, puoi testare localmente:

```bash
# Run all tests
pnpm test && cargo test

# Check coverage
pnpm test:coverage

# Lint
pnpm lint
cargo clippy
cargo fmt --check

# CodeScene (local)
codescene delta-analysis --base-revision origin/main
```

## Workflow Triggers

- **Pull Request**: verso `main`
- **Manuale**: `workflow_dispatch`

`ci.yml` non gira più su ogni push a `main`. CircleCI è la CI su `main`. Questo workflow resta per le PR (anche da fork) e per le esecuzioni manuali.

Nota: l'upload a Codecov da questo workflow gira sulle PR dello stesso repository e su `workflow_dispatch`. Le PR da fork saltano l'upload per evitare problemi di permessi OIDC. Gli upload su `main` dipendono da CircleCI e richiedono `CODECOV_TOKEN` nel context `tolaria-ci`.

## Status Checks

Tutti i check devono passare prima di poter fare merge.
Se un check fallisce, vedrai il dettaglio nei logs di GitHub Actions.
