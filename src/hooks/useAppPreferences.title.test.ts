import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AiAgentsStatus } from '../lib/aiAgents'
import type { Settings } from '../types'
import { useAppPreferences } from './useAppPreferences'

const native = vi.hoisted(() => ({ label: 'main', setTitle: vi.fn().mockResolvedValue(undefined) }))
vi.mock('../mock-tauri', () => ({ isTauri: () => true }))
vi.mock('@tauri-apps/api/window', () => ({ getCurrentWindow: () => native }))
vi.mock('./useAiAgentPreferences', () => ({ useAiAgentPreferences: () => ({}) }))
vi.mock('./useDocumentThemeMode', () => ({ useDocumentThemeMode: () => 'light' }))
vi.mock('./useTelemetry', () => ({ useTelemetry: () => {} }))
vi.mock('./useThemeMode', () => ({ useThemeMode: () => {} }))

describe('main window product name', () => {
  beforeEach(() => { native.label = 'main'; native.setTitle.mockClear() })

  it('updates the native title when the interface language changes', async () => {
    const { rerender } = renderHook(({ settings }) => useAppPreferences({
      settings, settingsLoaded: true, aiAgentsStatus: {} as AiAgentsStatus,
      onToast: () => {}, saveSettings: () => {},
    }), { initialProps: { settings: { ui_language: 'zh-CN' } as Settings } })

    await waitFor(() => expect(native.setTitle).toHaveBeenCalledWith('笔记本'))
    rerender({ settings: { ui_language: 'en' } as Settings })
    await waitFor(() => expect(native.setTitle).toHaveBeenLastCalledWith('notebook'))
  })

  it('does not replace a secondary window title', async () => {
    native.label = 'note-1'
    renderHook(() => useAppPreferences({
      settings: { ui_language: 'zh-CN' } as Settings, settingsLoaded: true,
      aiAgentsStatus: {} as AiAgentsStatus, onToast: () => {}, saveSettings: () => {},
    }))
    await waitFor(() => expect(document.documentElement.lang).toBe('zh-CN'))
    expect(native.setTitle).not.toHaveBeenCalled()
  })
})
