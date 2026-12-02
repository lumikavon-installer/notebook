import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const config = JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8'))
const linux = JSON.parse(readFileSync('src-tauri/tauri.linux.conf.json', 'utf8'))
const windows = JSON.parse(readFileSync('src-tauri/tauri.windows.conf.json', 'utf8'))

test('package mappings own the Linux command and include the Windows launcher', () => {
  for (const format of ['deb', 'rpm']) {
    assert.equal(linux.bundle.linux[format].files['/usr/local/bin/notebook-cli'], 'cli/notebook-cli')
  }
  assert.equal(windows.bundle.resources['cli/notebook-cli.cmd'], 'notebook-cli.cmd')
  assert.equal(windows.bundle.resources['cli/notebook-cli-system32.cmd'], 'notebook-cli-system32.cmd')
  assert.equal(windows.bundle.windows.nsis.installMode, 'perMachine')
  assert.equal(windows.bundle.windows.nsis.displayLanguageSelector, true)
  assert.equal(windows.bundle.windows.nsis.installerHooks, 'installer/notebook.nsh')
  const hook = readFileSync('src-tauri/installer/notebook.nsh', 'utf8')
  assert.match(hook, /SetRegView 64/)
  assert.match(hook, /notebook-cli-system32\.cmd/)
  assert.match(hook, /IfErrors notebook_install_rollback/)
  assert.match(hook, /notebook_copy_previous_shim/)
  assert.match(hook, /notebook_delete_new_shim/)
  assert.match(hook, /IfFileExists "\$SMPROGRAMS/)
  for (const file of ['src-tauri/cli/notebook-cli', 'src-tauri/cli/notebook-cli.cmd']) {
    assert.ok(readFileSync(file, 'utf8').includes(`notebook-cli ${config.version}`))
  }
})

test('Windows launcher validates arguments without launching the GUI', { skip: process.platform !== 'win32' }, () => {
  const run = (...args) => spawnSync('cmd.exe', ['/d', '/c', 'src-tauri\\cli\\notebook-cli.cmd', ...args], { encoding: 'utf8' })
  assert.match(run('--help').stdout, /Usage: notebook-cli/)
  assert.match(run('--version').stdout, new RegExp(`notebook-cli ${config.version.replaceAll('.', '\\.')}`))
  assert.equal(run('invalid').status, 2)
  assert.equal(run('show', 'extra').status, 2)
  assert.equal(run('show').status, 1)
})
