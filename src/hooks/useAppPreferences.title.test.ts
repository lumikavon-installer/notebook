import { renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import desktopConfig from '../../src-tauri/tauri.conf.json'
import developmentConfig from '../../src-tauri/tauri.dev.conf.json'
import macosConfig from '../../src-tauri/tauri.macos.conf.json'
import type { AiAgentsStatus } from '../lib/aiAgents'
import type { Settings } from '../types'
import { useAppPreferences } from './useAppPreferences'

vi.mock('./useAiAgentPreferences', () => ({ useAiAgentPreferences: () => ({}) }))
vi.mock('./useDocumentThemeMode', () => ({ useDocumentThemeMode: () => 'light' }))
vi.mock('./useThemeMode', () => ({ useThemeMode: () => {} }))

describe('main window product name', () => {
  it('uses the same native name across desktop configurations', () => {
    expect(desktopConfig.productName).toBe('notebook')
    expect(developmentConfig.productName).toBe('notebook')
    expect(desktopConfig.app.windows[0].title).toBe('notebook')
    expect(macosConfig.app.windows[0].title).toBe('notebook')
  })

  it('updates the document language when the interface language changes', async () => {
    const { rerender } = renderHook(({ settings }) => useAppPreferences({
      settings, settingsLoaded: true, aiAgentsStatus: {} as AiAgentsStatus,
      onToast: () => {}, saveSettings: () => {},
    }), { initialProps: { settings: { ui_language: 'zh-CN' } as Settings } })

    await waitFor(() => expect(document.documentElement.lang).toBe('zh-CN'))
    rerender({ settings: { ui_language: 'en' } as Settings })
    await waitFor(() => expect(document.documentElement.lang).toBe('en'))
  })
})
