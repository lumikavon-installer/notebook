import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createElement, useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AiAgentMessage } from '../lib/aiAgentConversation'
import { createStreamCallbacks } from '../lib/aiAgentStreamCallbacks'
import { aiWorkspaceSessionDispatchers, aiWorkspaceSessionSnapshot, resetAiWorkspaceSessionStoreForTests } from '../lib/aiWorkspaceSessionStore'
import { createMockAiStreamHook } from '../mock-tauri/mock-ai-stream'
import { streamAiAgent } from '../utils/streamAiAgent'
import { AiPanelView } from './AiPanel'
import { useAiPanelController, type AiPanelController } from './useAiPanelController'

const streamState = {
  responseAccRef: { current: '' },
  abortRef: { current: { aborted: false } },
  toolInputMapRef: { current: new Map<string, { tool: string; input?: string }>() },
  fileCallbacksRef: { current: undefined },
}

function startScriptedResponse(
  setMessages: React.Dispatch<React.SetStateAction<AiAgentMessage[]>>,
  setStatus: React.Dispatch<React.SetStateAction<'idle' | 'thinking' | 'tool-executing' | 'done' | 'error'>>,
): void {
  streamState.responseAccRef.current = ''
  const callbacks = createStreamCallbacks({
    agent: 'codex',
    messageId: 'scripted-message',
    vaultPath: '/vault',
    setMessages,
    setStatus,
    abortRef: streamState.abortRef,
    responseAccRef: streamState.responseAccRef,
    toolInputMapRef: streamState.toolInputMapRef,
    fileCallbacksRef: streamState.fileCallbacksRef,
  })
  void streamAiAgent({ agent: 'codex', message: 'Say hello', vaultPath: '/vault', callbacks })
}

function MockStreamingPanel() {
  const [messages, setMessages] = useState<AiAgentMessage[]>([])
  const [status, setStatus] = useState<'idle' | 'thinking' | 'tool-executing' | 'done' | 'error'>('idle')
  const sendMessage = () => {
    setMessages([{ id: 'scripted-message', userMessage: 'Say hello', actions: [], isStreaming: true }])
    startScriptedResponse(setMessages, setStatus)
  }
  const controller: AiPanelController = {
    agent: {
      messages,
      status,
      sendMessage: vi.fn(),
      stopMessage: vi.fn(),
      clearConversation: vi.fn(),
      addLocalMarker: vi.fn(),
      regenerateMessage: vi.fn(),
    },
    input: '',
    setInput: vi.fn(),
    linkedEntries: [],
    hasContext: false,
    isActive: status === 'thinking' || status === 'tool-executing',
    permissionMode: 'safe',
    handleSend: vi.fn(),
    handleStop: vi.fn(),
    handleNavigateWikilink: vi.fn(),
    handlePermissionModeChange: vi.fn(),
    handleNewChat: vi.fn(),
  }

  return createElement('div', null,
    createElement('button', { type: 'button', onClick: () => sendMessage() }, 'Send scripted prompt'),
    createElement(AiPanelView, { controller, onClose: vi.fn(), defaultAiAgent: 'codex' }),
  )
}

function WorkspaceChat({ onSendPrompt }: { onSendPrompt: (text: string) => void }) {
  const controller = useAiPanelController({
    vaultPath: '/vault',
    defaultAiAgent: 'codex',
    defaultAiAgentReady: true,
    sessionId: 'active-chat',
  })
  return <AiPanelView controller={controller} onClose={vi.fn()} onSendPrompt={onSendPrompt} showHeader={false} />
}

function typeComposerText(text: string) {
  const editor = screen.getByTestId('agent-input')
  editor.textContent = text
  fireEvent.input(editor)
  return screen.getByTestId('agent-input')
}

describe('scripted AI panel streams', () => {
  afterEach(() => {
    delete window.__mockHandlers
    delete window.__mockAiStream
    streamState.responseAccRef.current = ''
    streamState.abortRef.current = { aborted: false }
    streamState.toolInputMapRef.current.clear()
    act(resetAiWorkspaceSessionStoreForTests)
  })

  it('renders each released text chunk in the real AI panel', async () => {
    window.__mockHandlers = {}
    window.__mockAiStream = createMockAiStreamHook()
    window.__mockAiStream.setScript([
      { kind: 'text', text: 'Hello ' },
      { kind: 'text', text: 'frame by frame.' },
      { kind: 'done' },
    ])
    render(createElement(MockStreamingPanel))

    fireEvent.click(screen.getByRole('button', { name: 'Send scripted prompt' }))
    expect(await screen.findByText('Say hello')).toBeTruthy()
    expect(screen.queryByText('Hello')).toBeNull()

    act(() => { window.__mockAiStream?.next() })
    expect(await screen.findByText('Hello')).toBeTruthy()
    expect(screen.queryByText('frame by frame.')).toBeNull()

    act(() => { window.__mockAiStream?.next() })
    expect(await screen.findByText('Hello frame by frame.')).toBeTruthy()

    act(() => { window.__mockAiStream?.next() })
    expect(screen.getByText('Hello frame by frame.')).toBeTruthy()
  })

  it.each(['Enter', 'click'])('clears only the current transcript when submitted with %s', async (submit) => {
    window.__mockHandlers = {}
    window.__mockAiStream = createMockAiStreamHook()
    window.__mockAiStream.setScript([{ kind: 'text', text: 'unexpected reply' }])
    const streamStarted = vi.spyOn(window.__mockAiStream, 'subscribe')
    const onSendPrompt = vi.fn()
    const otherMessage = { id: 'other-message', userMessage: 'Other conversation', actions: [] }
    aiWorkspaceSessionDispatchers('active-chat').setMessages([
      { id: 'active-message', userMessage: 'Current conversation', actions: [], response: 'Previous answer' },
    ])
    const otherSession = aiWorkspaceSessionDispatchers('other-chat')
    otherSession.setMessages([otherMessage])
    otherSession.setStatus('thinking')
    render(<WorkspaceChat onSendPrompt={onSendPrompt} />)

    const editor = typeComposerText(' /clear ')
    expect(screen.getByText('Previous answer')).toBeVisible()
    await act(async () => {
      if (submit === 'Enter') fireEvent.keyDown(editor, { key: 'Enter' })
      else fireEvent.click(screen.getByTestId('agent-send'))
    })

    expect(aiWorkspaceSessionSnapshot('active-chat')).toEqual({ messages: [], status: 'idle' })
    expect(aiWorkspaceSessionSnapshot('other-chat')).toEqual({ messages: [otherMessage], status: 'thinking' })
    expect(screen.getByTestId('agent-input')).toBeEmptyDOMElement()
    expect(onSendPrompt).not.toHaveBeenCalled()
    expect(streamStarted).not.toHaveBeenCalled()
  })

  it('keeps the stop flow while streaming and clears safely after the response stops', async () => {
    window.__mockHandlers = {}
    window.__mockAiStream = createMockAiStreamHook()
    window.__mockAiStream.setScript([
      { kind: 'text', text: 'Partial response' },
      { kind: 'text', text: 'Late response' },
      { kind: 'done' },
    ])
    const streamStarted = vi.spyOn(window.__mockAiStream, 'subscribe')
    const onSendPrompt = vi.fn()
    render(<WorkspaceChat onSendPrompt={onSendPrompt} />)
    await act(async () => { fireEvent.keyDown(typeComposerText('Begin a response'), { key: 'Enter' }) })
    await waitFor(() => expect(streamStarted).toHaveBeenCalledOnce())
    act(() => { window.__mockAiStream?.next() })
    expect(await screen.findByText('Partial response')).toBeVisible()

    const editor = screen.getByTestId('agent-input')
    fireEvent.keyDown(editor, { key: 'Enter' })
    expect(editor).toHaveAttribute('contenteditable', 'false')
    expect(screen.getByText('Partial response')).toBeVisible()
    fireEvent.click(screen.getByTestId('agent-stop'))
    await act(async () => {
      fireEvent.keyDown(typeComposerText('/clear'), { key: 'Enter' })
      window.__mockAiStream?.releaseUntil(3)
    })

    expect(aiWorkspaceSessionSnapshot('active-chat')).toEqual({ messages: [], status: 'idle' })
    expect(onSendPrompt).toHaveBeenCalledExactlyOnceWith('Begin a response')
    expect(streamStarted).toHaveBeenCalledOnce()
  })
})
