import { useState, useCallback, useSyncExternalStore } from 'react'
import { APP_STORAGE_KEYS, getAppStorageItem } from '../constants/appStorage'
import { getVaultConfig, updateVaultConfigField, subscribeVaultConfig } from '../utils/vaultConfigStore'

export type ViewMode = 'editor-only' | 'editor-list' | 'all'

function isViewMode(v: string | null | undefined): v is ViewMode {
  return v === 'editor-only' || v === 'editor-list' || v === 'all'
}

function loadViewMode(): ViewMode {
  const stored = getVaultConfig().view_mode
  if (isViewMode(stored)) return stored
  // Fallback to localStorage during initial load (before vault config is ready)
  const ls = getAppStorageItem('viewMode')
  if (isViewMode(ls)) return ls
  return 'all'
}

export function useViewMode(initialOverride?: ViewMode) {
  const storedViewMode = useSyncExternalStore(subscribeVaultConfig, loadViewMode, loadViewMode)
  const [windowViewMode, setWindowViewMode] = useState(initialOverride)
  const viewMode = windowViewMode ?? storedViewMode

  const setViewMode = useCallback((mode: ViewMode) => {
    if (initialOverride !== undefined) {
      setWindowViewMode(mode)
      return
    }
    try {
      localStorage.setItem(APP_STORAGE_KEYS.viewMode, mode)
    } catch {
      // The vault setting can still update while localStorage is unavailable.
    }
    updateVaultConfigField('view_mode', mode)
  }, [initialOverride])

  const sidebarVisible = viewMode === 'all'
  const noteListVisible = viewMode === 'all' || viewMode === 'editor-list'

  return { viewMode, setViewMode, sidebarVisible, noteListVisible }
}
