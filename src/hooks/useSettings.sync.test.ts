import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { invoke } from '@tauri-apps/api/core'
import { useSettings } from './useSettings'

const events = vi.hoisted(() => ({ changed: () => {} }))
vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn((_event: string, callback: () => void) => { events.changed = callback; return Promise.resolve(vi.fn()) }) }))
vi.mock('../mock-tauri', () => ({ isTauri: () => true, mockInvoke: vi.fn() }))
vi.mock('../lib/telemetry', () => ({ trackEvent: vi.fn() }))
beforeEach(() => vi.clearAllMocks())

it('reloads synced preferences and rejects an older draft without retrying its mutation', async () => {
  vi.mocked(invoke).mockResolvedValue({ theme_mode: 'light', settings_revision: 'old' })
  const { result } = renderHook(() => useSettings())
  await waitFor(() => expect(result.current.loaded).toBe(true))
  const draft = { ...result.current.settings, note_width_mode: 'wide' as const }
  vi.mocked(invoke).mockResolvedValue({ theme_mode: 'dark', settings_revision: 'new' })
  act(() => events.changed())
  await waitFor(() => expect(result.current.settings.theme_mode).toBe('dark'))
  vi.mocked(invoke).mockImplementation(async (command) => {
    if (command === 'save_settings') throw 'SYNC_LOCAL_CHANGED'
    return { theme_mode: 'dark', settings_revision: 'new' }
  })
  let saved: boolean | undefined
  await act(async () => { saved = await result.current.saveSettingsWithResult(draft) })
  expect(saved).toBe(false)
  expect(result.current.settings.theme_mode).toBe('dark')
  expect(vi.mocked(invoke).mock.calls.filter(([name]) => name === 'save_settings')).toEqual([
    ['save_settings', { settings: expect.objectContaining({ settings_revision: 'old', note_width_mode: 'wide' }) }],
  ])
})
