import { useCallback, useRef, useState, type CSSProperties } from 'react'
import { cn } from '@/lib/utils'
import { readAiSidePanelPreference, writeAiSidePanelPreference } from '../lib/aiSidePanelPreferences'

export type AiWorkspaceMode = 'docked' | 'side' | 'window'

export interface AiWorkspaceSizing {
  onSidebarResize: (delta: number) => void
  onWorkspaceResize: (deltaWidth: number, deltaHeight: number) => void
  sidebarWidth: number
  workspaceSize: { height: number; width: number }
}

const DEFAULT_DOCKED_WORKSPACE_SIZE = { height: 540, width: 560 }
const MIN_DOCKED_WORKSPACE_SIZE = { height: 360, width: 460 }
const DEFAULT_SIDE_WORKSPACE_WIDTH = 360
const MIN_SIDE_WORKSPACE_WIDTH = 320
const WORKSPACE_HORIZONTAL_MARGIN = 32
const WORKSPACE_MAX_WIDTH = `calc(100vw - ${WORKSPACE_HORIZONTAL_MARGIN}px)`
const DEFAULT_SIDEBAR_WIDTH = 168
const MIN_SIDEBAR_WIDTH = 132
const MAX_SIDEBAR_WIDTH = 240

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

function maxWorkspaceSize(minWidth: number): { height: number; width: number } {
  if (typeof window === 'undefined') return { height: 680, width: 880 }

  return {
    height: Math.max(MIN_DOCKED_WORKSPACE_SIZE.height, window.innerHeight - 88),
    width: Math.max(minWidth, window.innerWidth - WORKSPACE_HORIZONTAL_MARGIN),
  }
}

function readStoredSideWorkspaceWidth(): number {
  const stored = readAiSidePanelPreference('width')
  if (stored === null) return DEFAULT_SIDE_WORKSPACE_WIDTH
  const width = Number(stored)
  return Number.isFinite(width) ? Math.max(MIN_SIDE_WORKSPACE_WIDTH, width) : DEFAULT_SIDE_WORKSPACE_WIDTH
}

export function workspaceClassName(mode: AiWorkspaceMode, expanded = false): string {
  if (mode === 'side') {
    return cn(
      'z-20 flex h-full min-h-0 overflow-hidden border-l border-sidebar-border bg-sidebar text-sidebar-foreground',
      expanded ? 'absolute inset-0 border-l-0' : 'relative shrink-0',
    )
  }

  if (mode === 'window') {
    return 'flex h-full w-full overflow-hidden bg-background text-foreground'
  }

  return 'fixed right-4 bottom-[30px] z-40 flex overflow-hidden rounded-lg border border-border bg-background text-foreground'
}

export function workspaceStyle(
  mode: AiWorkspaceMode,
  size: AiWorkspaceSizing['workspaceSize'],
  expanded = false,
): CSSProperties | undefined {
  if (mode === 'window') return undefined
  if (mode === 'side') {
    if (expanded) return undefined
    return {
      maxWidth: WORKSPACE_MAX_WIDTH,
      minWidth: MIN_SIDE_WORKSPACE_WIDTH,
      width: size.width,
    }
  }

  return {
    height: size.height,
    maxHeight: 'calc(100vh - 62px)',
    maxWidth: WORKSPACE_MAX_WIDTH,
    minHeight: MIN_DOCKED_WORKSPACE_SIZE.height,
    minWidth: MIN_DOCKED_WORKSPACE_SIZE.width,
    width: size.width,
  }
}

export function useAiWorkspaceSizing(mode: AiWorkspaceMode, persistSidePanel: boolean): AiWorkspaceSizing {
  const [workspaceSize, setWorkspaceSize] = useState(() => (
    mode === 'side'
      ? { height: DEFAULT_DOCKED_WORKSPACE_SIZE.height, width: persistSidePanel ? readStoredSideWorkspaceWidth() : DEFAULT_SIDE_WORKSPACE_WIDTH }
      : DEFAULT_DOCKED_WORKSPACE_SIZE
  ))
  const workspaceSizeRef = useRef(workspaceSize)
  const [sidebarWidth, setSidebarWidth] = useState(DEFAULT_SIDEBAR_WIDTH)

  const onWorkspaceResize = useCallback((deltaWidth: number, deltaHeight: number) => {
    if (mode === 'window') return
    const current = workspaceSizeRef.current
    const minWidth = mode === 'side' ? MIN_SIDE_WORKSPACE_WIDTH : MIN_DOCKED_WORKSPACE_SIZE.width
    const max = maxWorkspaceSize(minWidth)
    const visibleWidth = mode === 'side' ? Math.min(current.width, max.width) : current.width
    const width = clampNumber(visibleWidth + deltaWidth, minWidth, max.width)
    if (mode === 'side' && width === visibleWidth) return

    const next = {
      height: clampNumber(current.height + deltaHeight, MIN_DOCKED_WORKSPACE_SIZE.height, max.height),
      width,
    }
    workspaceSizeRef.current = next
    if (mode === 'side' && persistSidePanel) writeAiSidePanelPreference('width', width)
    setWorkspaceSize(next)
  }, [mode, persistSidePanel])
  const onSidebarResize = useCallback((delta: number) => {
    setSidebarWidth((current) => clampNumber(current + delta, MIN_SIDEBAR_WIDTH, MAX_SIDEBAR_WIDTH))
  }, [])

  return { onSidebarResize, onWorkspaceResize, sidebarWidth, workspaceSize }
}
