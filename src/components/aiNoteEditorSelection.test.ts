import { BlockNoteEditor, type PartialBlock } from '@blocknote/core'
import { EditorSelection, EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { NodeSelection, TextSelection } from '@tiptap/pm/state'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { aiNoteEditorSelectionPoint, captureRawAiNoteEditor, captureRichAiNoteEditor } from './aiNoteEditorSelection'
import { schema } from './editorSchema'

const cleanups: Array<() => void> = []

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup()
  vi.unstubAllGlobals()
})

function mountRaw(markdown: string, anchor: number, head = anchor) {
  const view = new EditorView({ doc: markdown, parent: document.body, selection: { anchor, head } })
  cleanups.push(() => view.destroy())
  return view
}

function mountRich(initialContent: PartialBlock[]) {
  vi.stubGlobal('ClipboardEvent', Event)
  const mount = document.body.appendChild(document.createElement('div'))
  const editor = BlockNoteEditor.create({ initialContent, schema })
  editor.mount(mount)
  cleanups.push(() => {
    editor.unmount()
    mount.remove()
  })
  return editor
}

function selectRich(editor: ReturnType<typeof mountRich>, from: number, to = from) {
  const view = editor.prosemirrorView!
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, from, to)))
}

describe('raw AI note editor', () => {
  it('replaces the captured text after the caret moves and preserves frontmatter', () => {
    const prefix = '---\ntype: Note\n---\n'
    const view = mountRaw(`${prefix}\nBefore target after\n`, prefix.length + 8, prefix.length + 14)
    const snapshot = captureRawAiNoteEditor(view)
    expect(snapshot).toMatchObject({ markdown: '\nBefore target after\n', selectedText: 'target', hasSelection: true })

    view.dispatch({ selection: { anchor: view.state.doc.length } })
    expect(snapshot?.apply('**replacement**')).toBe(true)
    expect(view.state.doc.toString()).toBe(`${prefix}\nBefore **replacement** after\n`)
  })

  it('rejects stale and read-only snapshots', () => {
    const view = mountRaw('Before target after', 7, 13)
    const snapshot = captureRawAiNoteEditor(view)
    view.dispatch({ changes: { from: 0, insert: 'Changed ' } })
    expect(snapshot?.isCurrent()).toBe(false)
    expect(snapshot?.apply('replacement')).toBe(false)

    const updatedSnapshot = captureRawAiNoteEditor(view)
    view.setState(EditorState.create({ doc: view.state.doc, extensions: EditorState.readOnly.of(true) }))
    expect(updatedSnapshot?.apply('replacement')).toBe(false)
    expect(captureRawAiNoteEditor(view)).toBeNull()
  })

  it('inserts into an empty document and under a closing YAML delimiter', () => {
    const empty = mountRaw('', 0)
    expect(captureRawAiNoteEditor(empty)?.apply('Generated')).toBe(true)
    expect(empty.state.doc.toString()).toBe('Generated')

    const prefix = '---\ntype: Note\n---'
    const metadataOnly = mountRaw(prefix, 0)
    expect(captureRawAiNoteEditor(metadataOnly)).toMatchObject({ markdown: '', hasSelection: false })
    expect(captureRawAiNoteEditor(metadataOnly)?.apply('Generated')).toBe(true)
    expect(metadataOnly.state.doc.toString()).toBe(`${prefix}\nGenerated`)
  })

  it('replaces an empty raw H1 and keeps the note line separator', () => {
    const view = mountRaw('', 0)
    view.setState(EditorState.create({
      doc: '---\r\ntype: Note\r\n---\r\n# ',
      extensions: EditorState.lineSeparator.of('\r\n'),
    }))
    expect(captureRawAiNoteEditor(view)?.apply('# Fresh title\n\nGenerated body')).toBe(true)
    expect(view.state.doc.lines).toBe(6)
    expect(view.state.sliceDoc()).toBe('---\r\ntype: Note\r\n---\r\n# Fresh title\r\n\r\nGenerated body')
  })

  it('rejects selections crossing YAML and raw editors with multiple ranges', () => {
    const view = mountRaw('---\ntype: Note\n---\nBody', 7, 22)
    expect(captureRawAiNoteEditor(view)).toBeNull()

    view.setState(EditorState.create({
      doc: 'Before target after',
      selection: EditorSelection.create([EditorSelection.range(0, 6), EditorSelection.range(7, 13)]),
      extensions: EditorState.allowMultipleSelections.of(true),
    }))
    expect(captureRawAiNoteEditor(view)).toBeNull()
  })

  it('rejects applying after the source editor has disconnected', () => {
    const view = mountRaw('Body', 0, 4)
    const snapshot = captureRawAiNoteEditor(view)
    view.dom.remove()
    expect(snapshot?.apply('Changed')).toBe(false)
  })
})

describe('rich AI note editor', () => {
  it('replaces only the captured text after the caret moves and allows undo', () => {
    const editor = mountRich([
      { type: 'paragraph', content: 'Before target after' },
      { type: 'paragraph', content: 'Next block' },
    ])
    selectRich(editor, 10, 16)
    const snapshot = captureRichAiNoteEditor(editor)
    expect(snapshot).toMatchObject({ selectedText: 'target', hasSelection: true })

    selectRich(editor, 3)
    expect(snapshot?.apply('**replacement**')).toBe(true)
    expect(captureRichAiNoteEditor(editor)?.markdown.trim()).toBe('Before **replacement** after\n\nNext block')
    editor.undo()
    expect(captureRichAiNoteEditor(editor)?.markdown.trim()).toBe('Before target after\n\nNext block')
  })

  it('inserts Markdown into a new rich note with an empty H1', () => {
    const editor = mountRich([{ type: 'heading', props: { level: 1 }, content: '' }])
    selectRich(editor, 3)
    const snapshot = captureRichAiNoteEditor(editor)
    expect(snapshot?.hasSelection).toBe(false)
    expect(['', '#']).toContain(snapshot?.markdown.trim())
    expect(snapshot?.apply('# Generated title\n\nGenerated body')).toBe(true)
    expect(captureRichAiNoteEditor(editor)?.markdown.trim()).toBe('# Generated title\n\nGenerated body')
  })

  it('inserts generated math as editor nodes in an existing note and allows undo', () => {
    const editor = mountRich([{ type: 'paragraph', content: 'Before target after' }])
    const latex = String.raw`\left\{x\,\middle|\,x>1\right\}`
    selectRich(editor, 10, 16)

    expect(captureRichAiNoteEditor(editor)?.apply(`$${latex}$`)).toBe(true)
    expect(editor.document[0].content).toMatchObject([
      { type: 'text', text: 'Before ' },
      { type: 'mathInline', props: { latex } },
      { type: 'text', text: ' after' },
    ])
    editor.undo()
    expect(captureRichAiNoteEditor(editor)?.markdown.trim()).toBe('Before target after')
  })

  it('rejects stale rich snapshots', () => {
    const editor = mountRich([{ type: 'paragraph', content: 'Before target after' }])
    selectRich(editor, 10, 16)
    const snapshot = captureRichAiNoteEditor(editor)
    const view = editor.prosemirrorView!
    view.dispatch(view.state.tr.insertText('Changed ', 3))

    expect(snapshot?.isCurrent()).toBe(false)
    expect(snapshot?.apply('replacement')).toBe(false)
    expect(editor.prosemirrorView?.state.doc.textContent).toBe('Changed Before target after')
  })

  it('rejects rich node selections and snapshots from a detached rich view', () => {
    const editor = mountRich([{ type: 'paragraph', content: 'Before target after' }])
    selectRich(editor, 10, 16)
    const snapshot = captureRichAiNoteEditor(editor)
    const view = editor.prosemirrorView!
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 1)))
    expect(captureRichAiNoteEditor(editor)).toBeNull()
    view.dom.remove()
    expect(snapshot?.apply('Changed')).toBe(false)
  })

  it('uses the end of the active raw text selection for the popup coordinates', () => {
    const editor = mountRich([{ type: 'paragraph', content: 'Rich body' }])
    const raw = mountRaw('Raw body', 8, 4)
    const coordsAtPos = vi.spyOn(raw, 'coordsAtPos').mockReturnValue({ left: 10, right: 11, top: 12, bottom: 13 })
    expect(aiNoteEditorSelectionPoint(editor, raw)).toEqual({ left: 10, top: 12 })
    expect(coordsAtPos).toHaveBeenCalledWith(8)
  })
})
