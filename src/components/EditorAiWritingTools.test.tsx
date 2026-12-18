import { createRef, useContext } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { EditorAiWritingTools, type EditorAiWritingToolsProps } from './EditorAiWritingTools'
import { EditorAiWritingActions } from './editorAiWritingActions'

const { capture, apply, selectionPoint } = vi.hoisted(() => ({
  capture: vi.fn(), apply: vi.fn(), selectionPoint: vi.fn(),
}))

vi.mock('./aiNoteEditorSelection', () => ({
  captureRichAiNoteEditor: capture,
  captureRawAiNoteEditor: vi.fn(),
  aiNoteEditorSelectionPoint: selectionPoint,
}))

vi.mock('../hooks/useVaultAccess', () => ({ useSharedReadOnly: () => false }))
vi.mock('../utils/aiNoteWriting', () => ({ titledAiNoteMarkdown: () => '# Project plan\n\nDraft' }))

vi.mock('./AiNoteWritingDialog', () => ({
  AiNoteWritingDialog: ({ mode, onApply }: {
    mode: string
    onApply: (answer: string, instruction: string) => Promise<boolean>
  }) => <button type="button" onClick={() => void onApply('Draft', 'Draft a plan')}>{mode}</button>,
}))

function NoteSurface({ scopeRef }: { scopeRef: EditorAiWritingToolsProps['scopeRef'] }) {
  const actions = useContext(EditorAiWritingActions)
  return (
    <div ref={scopeRef}>
      <button type="button">Editor</button>
      <input aria-label="Filename input" />
      <button type="button" onClick={() => actions?.smartRename()}>Smart rename</button>
    </div>
  )
}

function setup(path = '/vault/untitled-note-1.md') {
  const scopeRef = createRef<HTMLDivElement>()
  const props = {
    locale: 'en',
    scopeRef,
    editor: {},
    path,
    rawMode: false,
    target: { kind: 'agent', agent: 'opencode', id: 'agent:opencode', label: 'OpenCode', shortLabel: 'OpenCode' },
    vaultPath: '/vault',
    flushContent: vi.fn(),
    renameFilename: vi.fn().mockResolvedValue(true),
    nameGeneratedNote: vi.fn(),
  } satisfies Omit<EditorAiWritingToolsProps, 'editor' | 'children'> & { editor: unknown }
  const renderTools = (activePath: string) => (
    <EditorAiWritingTools {...props} editor={props.editor as EditorAiWritingToolsProps['editor']} path={activePath}>
      <NoteSurface scopeRef={scopeRef} />
    </EditorAiWritingTools>
  )
  return { ...render(renderTools(path)), props, renderTools }
}

describe('EditorAiWritingTools', () => {
  beforeEach(() => {
    apply.mockReset().mockReturnValue(true)
    selectionPoint.mockReset().mockReturnValue(null)
    capture.mockReset().mockReturnValue({ markdown: '', selectedText: '', hasSelection: false, isCurrent: () => true, apply })
  })

  it('opens with Ctrl+I and names an empty note after writing its title', async () => {
    const { props } = setup()
    fireEvent.keyDown(screen.getByRole('button', { name: 'Editor' }), { key: 'i', ctrlKey: true })
    fireEvent.click(screen.getByRole('button', { name: 'insert' }))

    await waitFor(() => expect(props.nameGeneratedNote).toHaveBeenCalledWith(props.path, 'Project plan'))
    expect(apply).toHaveBeenCalledWith('# Project plan\n\nDraft')
    expect(props.flushContent).toHaveBeenCalledWith(props.path)
  })

  it('dismisses the pending edit when the active note changes', () => {
    const { rerender, renderTools } = setup()
    fireEvent.keyDown(screen.getByRole('button', { name: 'Editor' }), { key: 'i', ctrlKey: true })
    expect(screen.getByRole('button', { name: 'insert' })).toBeVisible()

    rerender(renderTools('/vault/another.md'))
    expect(screen.queryByRole('button', { name: 'insert' })).toBeNull()
    expect(apply).not.toHaveBeenCalled()
  })

  it('leaves Ctrl+I alone inside a filename input', () => {
    setup()
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Filename input' }), { key: 'i', ctrlKey: true })
    expect(capture).not.toHaveBeenCalled()
  })

  it('opens the rewrite dialog from the selection button without renaming the note', async () => {
    selectionPoint.mockReturnValue({ left: 40, top: 80 })
    capture.mockReturnValue({
      markdown: '# Existing title\n\nBefore the selection, and after.',
      selectedText: 'the selection', hasSelection: true, isCurrent: () => true, apply,
    })
    const { props } = setup('/vault/existing-title.md')
    screen.getByRole('button', { name: 'Editor' }).focus()
    fireEvent.click(await screen.findByRole('button', { name: 'Rewrite selection with AI' }))
    fireEvent.click(screen.getByRole('button', { name: 'rewrite' }))

    await waitFor(() => expect(apply).toHaveBeenCalledWith('Draft'))
    expect(props.nameGeneratedNote).not.toHaveBeenCalled()
    expect(props.renameFilename).not.toHaveBeenCalled()
  })

  it('accepts a smart rename through the existing filename handler', async () => {
    const { props } = setup('/vault/existing-title.md')
    fireEvent.click(screen.getByRole('button', { name: 'Smart rename' }))
    fireEvent.click(screen.getByRole('button', { name: 'rename' }))

    await waitFor(() => expect(props.renameFilename).toHaveBeenCalledWith(props.path, 'Draft'))
    expect(props.flushContent).toHaveBeenCalledWith(props.path)
    expect(apply).not.toHaveBeenCalled()
  })
})
