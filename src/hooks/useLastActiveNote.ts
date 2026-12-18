import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { APP_STORAGE_KEYS } from '../constants/appStorage'
import type { VaultEntry } from '../types'
import { normalizeNotePathForIdentity, notePathsCollide, notePathsMatch } from '../utils/notePathIdentity'
import { markStartupPhase } from '../lib/startupPerformance'

interface LastActiveNoteOptions {
  activeTabPath: string | null
  enabled: boolean
  entries: VaultEntry[]
  isVaultLoading: boolean
  openNote: (entry: VaultEntry) => Promise<void>
  /** Wins over the stored note when it names one, e.g. the note in a shared web URL. */
  preferredEntry?: (entries: VaultEntry[]) => VaultEntry | undefined
  waitForMountedNote?: (path: string) => boolean
}

type CompleteRestoration = () => void

function loadLastActiveNotePath(): string | null {
  try {
    return localStorage.getItem(APP_STORAGE_KEYS.lastActiveNotePath)
  } catch {
    return null
  }
}

function saveLastActiveNotePath(path: string | null): void {
  try {
    if (path) {
      localStorage.setItem(APP_STORAGE_KEYS.lastActiveNotePath, path)
    } else {
      localStorage.removeItem(APP_STORAGE_KEYS.lastActiveNotePath)
    }
  } catch {
    // Ignore unavailable or restricted localStorage implementations.
  }
}

function findStoredEntry(entries: VaultEntry[], storedPath: string | null): VaultEntry | undefined {
  if (!storedPath) return undefined
  const exact = entries.find((entry) => notePathsMatch(entry.path, storedPath))
  if (exact || !/^(?:[a-z]:\/|\/\/)/i.test(normalizeNotePathForIdentity(storedPath))) return exact

  const matches = entries.filter((entry) => notePathsCollide(entry.path, storedPath))
  return matches.length === 1 ? matches[0] : undefined
}

function openRestoredNote(
  entry: VaultEntry,
  openNote: LastActiveNoteOptions['openNote'],
  storedPath: string | null,
  complete?: CompleteRestoration,
): void {
  markStartupPhase('last_active_note_restore_started')
  void openNote(entry).then(() => {
    markStartupPhase('last_active_note_restored')
    complete?.()
  }, () => {
    if (storedPath && storedPath === loadLastActiveNotePath()) saveLastActiveNotePath(null)
    complete?.()
  })
}

function restoreLastActiveNote(
  options: Pick<LastActiveNoteOptions, 'activeTabPath' | 'entries' | 'openNote' | 'preferredEntry' | 'waitForMountedNote'>,
  complete: CompleteRestoration,
  deferMountedNote: (path: string) => void,
): void {
  if (options.activeTabPath) {
    complete()
    return
  }

  const storedPath = loadLastActiveNotePath()
  const storedEntry = options.preferredEntry?.(options.entries) ?? findStoredEntry(options.entries, storedPath)
  if (!storedEntry) {
    if (storedPath && options.waitForMountedNote?.(storedPath)) deferMountedNote(storedPath)
    else if (storedPath) saveLastActiveNotePath(null)
    complete()
    return
  }

  openRestoredNote(storedEntry, options.openNote, storedPath, complete)
}

export function useLastActiveNote({
  activeTabPath,
  enabled,
  entries,
  isVaultLoading,
  openNote,
  preferredEntry,
  waitForMountedNote,
}: LastActiveNoteOptions): boolean {
  const restoreAttemptedRef = useRef(!enabled)
  const deferredNotePathRef = useRef<string | null>(null)
  const [restorationComplete, setRestorationComplete] = useState(!enabled)

  useEffect(() => {
    if (!enabled || isVaultLoading || restoreAttemptedRef.current) return

    const timer = window.setTimeout(() => {
      restoreAttemptedRef.current = true
      restoreLastActiveNote(
        { activeTabPath, entries, openNote, preferredEntry, waitForMountedNote },
        () => { setRestorationComplete(true); },
        (path) => { deferredNotePathRef.current = path },
      )
    }, 0)

    return () => { window.clearTimeout(timer); }
  }, [activeTabPath, enabled, entries, isVaultLoading, openNote, preferredEntry, waitForMountedNote])

  useLayoutEffect(() => {
    if (!enabled || !restorationComplete) return
    if (!activeTabPath && deferredNotePathRef.current) return
    deferredNotePathRef.current = null
    saveLastActiveNotePath(activeTabPath)
  }, [activeTabPath, enabled, restorationComplete])

  useEffect(() => {
    const path = deferredNotePathRef.current
    if (!enabled || !restorationComplete || !path || activeTabPath || isVaultLoading) return
    const entry = findStoredEntry(entries, path)
    if (!entry) return

    deferredNotePathRef.current = null
    openRestoredNote(entry, openNote, path)
  }, [activeTabPath, enabled, entries, isVaultLoading, openNote, restorationComplete])

  return restorationComplete
}
