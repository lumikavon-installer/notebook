import { createContext } from 'react'

export const EditorAiWritingActions = createContext<{
  quickInsert: () => void
  smartRename?: () => void
} | null>(null)
