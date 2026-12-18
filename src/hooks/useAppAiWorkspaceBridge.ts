import { useCallback, useEffect } from 'react'
import { SETTINGS_SECTION_IDS } from '../components/settingsSectionIds'
import { AI_WORKSPACE_DOCK_REQUESTED_EVENT, OPEN_AI_CHAT_EVENT } from '../utils/aiPromptBridge'

interface UseAppAiWorkspaceBridgeOptions {
  aiFeaturesEnabled: boolean
  aiWorkspaceWindow: boolean
  closeAIChat: () => void
  openAIChat: () => void
  openSettings: () => void
  setSettingsInitialSectionId: (sectionId: string | null) => void
  showAIChat: boolean
}

interface AppAiWorkspaceBridge {
  effectiveShowAIChat: boolean
  handleOpenAiSettings: () => void
  handleOpenDockedAiWorkspace: () => void
}

function useOpenAiChatEvent(aiFeaturesEnabled: boolean, openAiWorkspace: () => void) {
  useEffect(() => {
    const handleOpenAiChat = () => {
      if (!aiFeaturesEnabled) return
      openAiWorkspace()
    }

    window.addEventListener(OPEN_AI_CHAT_EVENT, handleOpenAiChat)
    return () => window.removeEventListener(OPEN_AI_CHAT_EVENT, handleOpenAiChat)
  }, [aiFeaturesEnabled, openAiWorkspace])
}

function useDockRequestEvent(aiFeaturesEnabled: boolean, aiWorkspaceWindow: boolean, openAIChat: () => void) {
  useEffect(() => {
    if (aiWorkspaceWindow) return

    const handleDockRequest = () => {
      if (!aiFeaturesEnabled) return
      openAIChat()
    }

    window.addEventListener(AI_WORKSPACE_DOCK_REQUESTED_EVENT, handleDockRequest)

    return () => {
      window.removeEventListener(AI_WORKSPACE_DOCK_REQUESTED_EVENT, handleDockRequest)
    }
  }, [aiFeaturesEnabled, aiWorkspaceWindow, openAIChat])
}

function useCloseDisabledAiWorkspace(aiFeaturesEnabled: boolean, closeAIChat: () => void, showAIChat: boolean) {
  useEffect(() => {
    if (!aiFeaturesEnabled && showAIChat) closeAIChat()
  }, [aiFeaturesEnabled, closeAIChat, showAIChat])
}

export function useAppAiWorkspaceBridge(options: UseAppAiWorkspaceBridgeOptions): AppAiWorkspaceBridge {
  const {
    aiFeaturesEnabled,
    aiWorkspaceWindow,
    closeAIChat,
    openAIChat,
    openSettings,
    setSettingsInitialSectionId,
    showAIChat,
  } = options
  useCloseDisabledAiWorkspace(aiFeaturesEnabled, closeAIChat, showAIChat)
  useDockRequestEvent(aiFeaturesEnabled, aiWorkspaceWindow, openAIChat)

  const handleOpenAiSettings = useCallback(() => {
    setSettingsInitialSectionId(SETTINGS_SECTION_IDS.ai)
    openSettings()
  }, [openSettings, setSettingsInitialSectionId])

  useOpenAiChatEvent(aiFeaturesEnabled, openAIChat)

  return {
    effectiveShowAIChat: aiFeaturesEnabled && showAIChat,
    handleOpenAiSettings,
    handleOpenDockedAiWorkspace: openAIChat,
  }
}
