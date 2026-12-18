import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { OPEN_AI_CHAT_EVENT } from '../utils/aiPromptBridge'
import { useAppAiWorkspaceBridge } from './useAppAiWorkspaceBridge'

function renderBridge(aiFeaturesEnabled = true) {
  const openAIChat = vi.fn()
  const hook = renderHook(() => useAppAiWorkspaceBridge({
    aiFeaturesEnabled,
    aiWorkspaceWindow: false,
    closeAIChat: vi.fn(),
    openAIChat,
    openSettings: vi.fn(),
    setSettingsInitialSectionId: vi.fn(),
    showAIChat: false,
  }))

  return { ...hook, openAIChat }
}

describe('useAppAiWorkspaceBridge', () => {
  it('opens the docked workspace', () => {
    const { result, openAIChat } = renderBridge()

    act(() => result.current.handleOpenDockedAiWorkspace())

    expect(openAIChat).toHaveBeenCalledOnce()
  })

  it.each([true, false])('handles the open-chat event with AI features enabled set to %s', (enabled) => {
    const { openAIChat } = renderBridge(enabled)
    act(() => window.dispatchEvent(new Event(OPEN_AI_CHAT_EVENT)))
    expect(openAIChat).toHaveBeenCalledTimes(enabled ? 1 : 0)
  })
})
