import { beforeEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { invoke } from '@tauri-apps/api/core'
import { PreferenceSyncSection } from './PreferenceSyncSection'
import { createTranslator } from '../lib/i18n'
import { trackPreferenceSync } from '../lib/productAnalytics'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))
vi.mock('../lib/productAnalytics', () => ({ trackPreferenceSync: vi.fn() }))
const connected = { registered: true, enabled: true, auto_sync: false, manager_auto_sync: false, last_synced_at: null, error_code: null, running: false }
beforeEach(() => { vi.clearAllMocks(); vi.mocked(invoke).mockResolvedValue(connected) })

it('supports manual sync with automatic participation disabled and records categorical analytics', async () => {
  render(<PreferenceSyncSection t={createTranslator('en')} />)
  const button = await screen.findByRole('button', { name: 'Sync now' })
  await waitFor(() => expect(button).toBeEnabled())
  fireEvent.click(button)
  await waitFor(() => expect(invoke).toHaveBeenCalledWith('preference_sync_now', undefined))
  expect(trackPreferenceSync).toHaveBeenCalledWith('success')
})

it('changes this application’s participation without changing global scheduling', async () => {
  render(<PreferenceSyncSection t={createTranslator('en')} />)
  const toggle = screen.getByRole('switch', { name: 'Automatic preference sync' })
  await waitFor(() => expect(toggle).toBeEnabled())
  fireEvent.click(toggle)
  await waitFor(() => expect(invoke).toHaveBeenCalledWith('preference_sync_set_auto', { enabled: true }))
  expect(vi.mocked(invoke).mock.calls.every(([name]) => name.startsWith('preference_sync_'))).toBe(true)
})

it('makes an offline manager visible and disables unavailable operations', async () => {
  vi.mocked(invoke).mockResolvedValue({ ...connected, error_code: 'AGENT_UNAVAILABLE' })
  render(<PreferenceSyncSection t={createTranslator('en')} />)
  expect(await screen.findByText('AI Config Manager is unavailable')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Sync now' })).toBeDisabled()
})

it('shows a failed manual result without retrying or reporting a connected manager offline', async () => {
  vi.mocked(invoke).mockImplementation(async (command) => {
    if (command === 'preference_sync_now') throw 'SYNC_LOCAL_CHANGED'
    return connected
  })
  render(<PreferenceSyncSection t={createTranslator('en')} />)
  const button = screen.getByRole('button', { name: 'Sync now' })
  await waitFor(() => expect(button).toBeEnabled())
  fireEvent.click(button)
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Error'))
  expect(trackPreferenceSync).toHaveBeenCalledWith('failure')
  expect(vi.mocked(invoke).mock.calls.filter(([command]) => command === 'preference_sync_now')).toHaveLength(1)
})
