import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { APP_STORAGE_KEYS } from '../constants/appStorage'
import type { VaultEntry } from '../types'
import { useLastActiveNote } from './useLastActiveNote'

const markStartupPhase = vi.hoisted(() => vi.fn())

vi.mock('../lib/startupPerformance', () => ({ markStartupPhase }))

const storage = (() => {
  let values: Record<string, string> = {}
  return {
    clear: () => { values = {} },
    getItem: (key: string) => values[key] ?? null,
    removeItem: (key: string) => { delete values[key] },
    setItem: (key: string, value: string) => { values[key] = value },
  }
})()

const storedEntry = { path: '/vault/topic/dev.md' } as VaultEntry

describe('useLastActiveNote', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    storage.clear()
    vi.stubGlobal('localStorage', storage)
  })

  it('waits for the vault scan before restoring the stored note', async () => {
    storage.setItem(APP_STORAGE_KEYS.lastActiveNotePath, storedEntry.path)
    const openNote = vi.fn(async () => {})
    const { rerender } = renderHook(
      ({ entries, isVaultLoading }) => useLastActiveNote({
        activeTabPath: null,
        enabled: true,
        entries,
        isVaultLoading,
        openNote,
      }),
      { initialProps: { entries: [] as VaultEntry[], isVaultLoading: false } },
    )

    rerender({ entries: [], isVaultLoading: true })
    await act(async () => vi.runAllTimers())
    expect(openNote).not.toHaveBeenCalled()

    rerender({ entries: [storedEntry], isVaultLoading: false })
    await act(async () => vi.runAllTimers())
    expect(openNote).toHaveBeenCalledWith(storedEntry)
    expect(markStartupPhase).toHaveBeenCalledWith('last_active_note_restore_started')
    expect(markStartupPhase).toHaveBeenCalledWith('last_active_note_restored')
  })

  it('clears a stored note that is missing after the vault scan', async () => {
    storage.setItem(APP_STORAGE_KEYS.lastActiveNotePath, '/vault/deleted.md')
    const { rerender } = renderHook(
      ({ isVaultLoading }) => useLastActiveNote({
        activeTabPath: null,
        enabled: true,
        entries: [],
        isVaultLoading,
        openNote: vi.fn(async () => {}),
      }),
      { initialProps: { isVaultLoading: true } },
    )

    rerender({ isVaultLoading: false })
    await act(async () => vi.runAllTimers())
    expect(storage.getItem(APP_STORAGE_KEYS.lastActiveNotePath)).toBeNull()
  })

  it('restores the last file when its mounted workspace is indexed after startup', async () => {
    storage.setItem(APP_STORAGE_KEYS.lastActiveNotePath, storedEntry.path)
    const waitForMountedNote = (path: string) => path === storedEntry.path
    const openNote = vi.fn(async () => {})
    const { result, rerender } = renderHook(
      ({ entries }) => useLastActiveNote({
        activeTabPath: null,
        enabled: true,
        entries,
        isVaultLoading: false,
        openNote,
        waitForMountedNote,
      }),
      { initialProps: { entries: [] as VaultEntry[] } },
    )

    await act(async () => vi.runAllTimers())
    expect(result.current).toBe(true)
    expect(storage.getItem(APP_STORAGE_KEYS.lastActiveNotePath)).toBe(storedEntry.path)

    rerender({ entries: [storedEntry] })
    await act(async () => vi.runAllTimers())
    expect(openNote).toHaveBeenCalledExactlyOnceWith(storedEntry)
  })

  it('keeps a new file selection when the saved workspace finishes loading later', async () => {
    storage.setItem(APP_STORAGE_KEYS.lastActiveNotePath, storedEntry.path)
    const openNote = vi.fn(async () => {})
    const { rerender } = renderHook(
      ({ entries, activeTabPath }) => useLastActiveNote({
        activeTabPath,
        enabled: true,
        entries,
        isVaultLoading: false,
        openNote,
        waitForMountedNote: () => true,
      }),
      { initialProps: { entries: [] as VaultEntry[], activeTabPath: null as string | null } },
    )

    await act(async () => vi.runAllTimers())
    const selectedPath = '/active-vault/selected.md'
    rerender({ entries: [], activeTabPath: selectedPath })
    rerender({ entries: [storedEntry], activeTabPath: selectedPath })

    expect(openNote).not.toHaveBeenCalled()
    expect(storage.getItem(APP_STORAGE_KEYS.lastActiveNotePath)).toBe(selectedPath)
  })

  it('persists later note selections', async () => {
    const { rerender } = renderHook(
      ({ activeTabPath }) => useLastActiveNote({
        activeTabPath,
        enabled: true,
        entries: [],
        isVaultLoading: false,
        openNote: vi.fn(async () => {}),
      }),
      { initialProps: { activeTabPath: null as string | null } },
    )

    await act(async () => vi.runAllTimers())
    rerender({ activeTabPath: storedEntry.path })
    expect(storage.getItem(APP_STORAGE_KEYS.lastActiveNotePath)).toBe(storedEntry.path)
  })

  it('restores a Windows note when the stored path uses a different separator and case', async () => {
    const entry = { path: 'D:\\Notes\\Project.md' } as VaultEntry
    storage.setItem(APP_STORAGE_KEYS.lastActiveNotePath, 'd:/notes/project.md')
    const openNote = vi.fn(async () => {})

    renderHook(() => useLastActiveNote({
      activeTabPath: null,
      enabled: true,
      entries: [entry],
      isVaultLoading: false,
      openNote,
    }))

    await act(async () => vi.runAllTimers())
    expect(openNote).toHaveBeenCalledExactlyOnceWith(entry)
  })

  it('does not guess between files distinguished by case when there is no exact match', async () => {
    const entries = ['D:\\Notes\\Project.md', 'D:\\Notes\\PROJECT.md'].map((path) => ({ path }) as VaultEntry)
    storage.setItem(APP_STORAGE_KEYS.lastActiveNotePath, 'd:/notes/project.md')
    const openNote = vi.fn(async () => {})

    renderHook(() => useLastActiveNote({ activeTabPath: null, enabled: true, entries, isVaultLoading: false, openNote }))

    await act(async () => vi.runAllTimers())
    expect(openNote).not.toHaveBeenCalled()
  })

  it('leaves main-window state untouched when restoration is disabled', async () => {
    storage.setItem(APP_STORAGE_KEYS.lastActiveNotePath, storedEntry.path)

    renderHook(() => useLastActiveNote({
      activeTabPath: '/vault/project/test.md',
      enabled: false,
      entries: [],
      isVaultLoading: false,
      openNote: vi.fn(async () => {}),
    }))
    await act(async () => vi.runAllTimers())

    expect(storage.getItem(APP_STORAGE_KEYS.lastActiveNotePath)).toBe(storedEntry.path)
  })
})
