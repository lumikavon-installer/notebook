import { test } from 'node:test'
import assert from 'node:assert/strict'
import { copyFileSync, existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'

test('System32 launcher finds the machine install and does not use an adjacent executable', { skip: process.platform !== 'win32' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'notebook cli & ! '))
  try {
    const system = join(dir, 'Windows', 'System32')
    const install = join(dir, 'Program Files', 'notebook & !')
    mkdirSync(system, { recursive: true })
    mkdirSync(install, { recursive: true })
    const shim = join(dir, 'shim.rs')
    const shimExe = join(dir, 'shim.exe')
    const marker = join(dir, 'launched')
    writeFileSync(shim, String.raw`
      fn main() {
        let exe = std::env::current_exe().unwrap();
        if exe.file_name().unwrap().to_string_lossy().eq_ignore_ascii_case("reg.exe") {
          let view = std::env::var("TEST_REG_VIEW").unwrap_or_default();
          if !view.is_empty() && !std::env::args().any(|arg| arg == format!("/reg:{}", view)) { std::process::exit(1); }
          let dir = std::env::var("TEST_INSTALL_DIR").unwrap_or_default();
          if dir.is_empty() { std::process::exit(1); }
          println!("    InstallDir    REG_SZ    {}", dir);
        } else {
          std::fs::write(std::env::var("TEST_MARKER").unwrap(), exe.to_string_lossy().as_bytes()).unwrap();
        }
      }
    `)
    const compile = spawnSync('rustc', [shim, '-o', shimExe], { encoding: 'utf8' })
    assert.equal(compile.status, 0, compile.stderr)
    copyFileSync(shimExe, join(system, 'reg.exe'))
    copyFileSync(shimExe, join(system, 'notebook.exe'))
    copyFileSync(shimExe, join(install, 'notebook.exe'))
    const launcher = resolve('src-tauri/cli/notebook-cli-system32.cmd')
    const run = (args, testInstallDir = install, view = '64') => spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/c', launcher, ...args], {
      encoding: 'utf8', env: { ...process.env, SystemRoot: join(dir, 'Windows'), TEST_INSTALL_DIR: testInstallDir, TEST_MARKER: marker, TEST_REG_VIEW: view },
    })
    assert.match(run(['--help']).stdout, /Usage: notebook-cli/)
    assert.match(run(['--version']).stdout, /^notebook-cli 0\.1\.0\s*$/)
    assert.equal(run(['invalid']).status, 2)
    assert.equal(run(['show', 'extra']).status, 2)
    const missing = run(['show'], '')
    assert.equal(missing.status, 1, missing.stderr)
    assert.equal(run(['show'], join(dir, 'missing')).status, 1)
    assert.equal(existsSync(marker), false)
    const result = run(['show'])
    assert.equal(result.status, 0, result.stderr)
    for (let i = 0; i < 50 && !existsSync(marker); i++) await delay(100)
    assert.equal(readFileSync(marker, 'utf8').toLowerCase(), join(install, 'notebook.exe').toLowerCase())
    rmSync(marker)
    assert.equal(run(['show'], install, '32').status, 0)
    for (let i = 0; i < 50 && !existsSync(marker); i++) await delay(100)
    assert.equal(readFileSync(marker, 'utf8').toLowerCase(), join(install, 'notebook.exe').toLowerCase())
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
