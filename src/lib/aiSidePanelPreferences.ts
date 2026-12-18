import { createContext } from 'react'

export const AiSidePanelPersistenceContext = createContext(false)

const AI_SIDE_PANEL_STORAGE_KEYS = {
  open: 'tolaria:ai-workspace-side-open',
  expanded: 'tolaria:ai-workspace-side-expanded',
  width: 'tolaria:ai-workspace-side-width',
} as const

type AiSidePanelPreference = keyof typeof AI_SIDE_PANEL_STORAGE_KEYS

export function readAiSidePanelPreference(preference: AiSidePanelPreference): string | null {
  try {
    return localStorage.getItem(AI_SIDE_PANEL_STORAGE_KEYS[preference])
  } catch {
    return null
  }
}

export function writeAiSidePanelPreference(preference: AiSidePanelPreference, value: boolean | number): void {
  try {
    localStorage.setItem(AI_SIDE_PANEL_STORAGE_KEYS[preference], String(value))
  } catch {
    // Storage may be unavailable or restricted in this window.
  }
}
