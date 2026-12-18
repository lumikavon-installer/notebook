import { TextSelection } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'
import { useLayoutEffect } from 'react'
import { readEditorPosition, type EditorPosition } from './editorPositionStore'
import { clampEditorSelection, restoreEditorScroll, syncRestoredSelectionOnFocus, trackEditorPosition } from './editorPositionTracking'

interface RichPositionEditor {
  readonly prosemirrorView: EditorView | null | undefined
  onSelectionChange: (callback: () => void) => () => void
}

interface RichEditorPositionOptions {
  editor: RichPositionEditor
  path: string | null
  /** Updated by the tab swap after the complete document has been applied. */
  version: number
  editorPositionVersion: (path: string) => number | null
}

function restoreRichPosition(view: EditorView, scroll: HTMLElement, position: EditorPosition): void {
  const { doc, selection, tr } = view.state
  const { anchor, head } = clampEditorSelection(position, doc.content.size)
  const restored = TextSelection.between(doc.resolve(anchor), doc.resolve(head))
  if (!selection.eq(restored)) view.dispatch(tr.setSelection(restored).setMeta('addToHistory', false))
  restoreEditorScroll(scroll, position)
}

export function useRichEditorPosition({ editor, path, version, editorPositionVersion }: RichEditorPositionOptions): void {
  useLayoutEffect(() => {
    if (!path) return
    let dispose: (() => void) | undefined
    const frame = window.requestAnimationFrame(() => {
      const view = editor.prosemirrorView
      const documentVersion = editorPositionVersion(path)
      const scroll = view?.dom.closest<HTMLElement>('.editor-scroll-area')
      if (!view || !scroll?.isConnected || documentVersion === null) return

      const ownsDocument = () => editorPositionVersion(path) === documentVersion && editor.prosemirrorView === view
      const saved = readEditorPosition(path, 'rich')
      let removeFocusSync: (() => void) | undefined
      if (saved) {
        restoreRichPosition(view, scroll, saved)
        removeFocusSync = syncRestoredSelectionOnFocus(view.dom, () => {
          if (ownsDocument()) view.focus()
        })
      }
      const position = trackEditorPosition(path, 'rich', scroll, () => ownsDocument() ? view.state.selection : null)
      const unsubscribe = editor.onSelectionChange(position.capture)
      dispose = () => {
        removeFocusSync?.()
        unsubscribe()
        position.dispose()
      }
    })
    return () => {
      window.cancelAnimationFrame(frame)
      dispose?.()
    }
  }, [editor, path, version, editorPositionVersion])
}
