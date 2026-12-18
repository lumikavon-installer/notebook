import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useLayoutEffect } from 'react'
import { APP_STORAGE_KEYS } from '../constants/appStorage'
import { useViewMode } from './useViewMode'
import { bindVaultConfigStore, getVaultConfig, resetVaultConfigStore } from '../utils/vaultConfigStore'

vi.mock('../mock-tauri', () => ({
  isTauri: () => false,
}))

describe('useViewMode', () => {
  beforeEach(() => {
    localStorage.clear()
    resetVaultConfigStore()
    bindVaultConfigStore(
      { zoom: null, view_mode: null, editor_mode: null, tag_colors: null, status_colors: null, property_display_modes: null },
      vi.fn(),
    )
  })

  it('defaults to "all" when no stored value', () => {
    const { result } = renderHook(() => useViewMode())
    expect(result.current.viewMode).toBe('all')
    expect(result.current.sidebarVisible).toBe(true)
    expect(result.current.noteListVisible).toBe(true)
  })

  it('loads persisted view mode from vault config', () => {
    resetVaultConfigStore()
    bindVaultConfigStore(
      { zoom: null, view_mode: 'editor-only', editor_mode: null, tag_colors: null, status_colors: null, property_display_modes: null },
      vi.fn(),
    )
    const { result } = renderHook(() => useViewMode())
    expect(result.current.viewMode).toBe('editor-only')
    expect(result.current.sidebarVisible).toBe(false)
    expect(result.current.noteListVisible).toBe(false)
  })

  it('setViewMode updates state and persists to vault config', () => {
    const { result } = renderHook(() => useViewMode())
    act(() => result.current.setViewMode('editor-list'))
    expect(result.current.viewMode).toBe('editor-list')
    expect(result.current.sidebarVisible).toBe(false)
    expect(result.current.noteListVisible).toBe(true)
    expect(getVaultConfig().view_mode).toBe('editor-list')
  })

  it('restores the sidebar layout before the vault configuration loads again', () => {
    const first = renderHook(() => useViewMode())
    act(() => first.result.current.setViewMode('editor-list'))
    first.unmount()
    resetVaultConfigStore()

    const { result } = renderHook(() => useViewMode())
    expect(result.current.sidebarVisible).toBe(false)
    expect(result.current.noteListVisible).toBe(true)
  })

  it('reads the restored vault layout even if it binds before subscriptions are installed', () => {
    const { result } = renderHook(() => {
      const layout = useViewMode()
      useLayoutEffect(() => {
        bindVaultConfigStore({ ...getVaultConfig(), view_mode: 'editor-list' }, vi.fn())
      }, [])
      return layout
    })

    expect(result.current.sidebarVisible).toBe(false)
    expect(result.current.noteListVisible).toBe(true)
  })

  it('does not replace the main sidebar layout from an auxiliary note window', () => {
    localStorage.setItem(APP_STORAGE_KEYS.viewMode, 'editor-list')
    const { result } = renderHook(() => useViewMode('editor-only'))

    act(() => result.current.setViewMode('all'))
    expect(result.current.sidebarVisible).toBe(true)
    expect(localStorage.getItem(APP_STORAGE_KEYS.viewMode)).toBe('editor-list')
    expect(getVaultConfig().view_mode).toBeNull()
  })

  it('editor-only hides both sidebar and note list', () => {
    const { result } = renderHook(() => useViewMode())
    act(() => result.current.setViewMode('editor-only'))
    expect(result.current.sidebarVisible).toBe(false)
    expect(result.current.noteListVisible).toBe(false)
  })

  it('editor-list hides sidebar but shows note list', () => {
    const { result } = renderHook(() => useViewMode())
    act(() => result.current.setViewMode('editor-list'))
    expect(result.current.sidebarVisible).toBe(false)
    expect(result.current.noteListVisible).toBe(true)
  })

  it('all mode shows both sidebar and note list', () => {
    const { result } = renderHook(() => useViewMode())
    act(() => result.current.setViewMode('editor-only'))
    act(() => result.current.setViewMode('all'))
    expect(result.current.sidebarVisible).toBe(true)
    expect(result.current.noteListVisible).toBe(true)
  })

  it('ignores invalid vault config values', () => {
    resetVaultConfigStore()
    bindVaultConfigStore(
      { zoom: null, view_mode: 'garbage' as never, editor_mode: null, tag_colors: null, status_colors: null, property_display_modes: null },
      vi.fn(),
    )
    const { result } = renderHook(() => useViewMode())
    expect(result.current.viewMode).toBe('all')
  })
})
