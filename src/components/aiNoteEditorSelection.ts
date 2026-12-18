import { markdownToHTML } from '@blocknote/core'
import type { useCreateBlockNote } from '@blocknote/react'
import { EditorView } from '@codemirror/view'
import { closeHistory } from '@tiptap/pm/history'
import { TextSelection } from '@tiptap/pm/state'
import { injectMathInBlocks, preProcessMathMarkdown } from '../utils/mathMarkdown'
import { serializeRichEditorBodyToMarkdown } from '../utils/richEditorMarkdown'
import { sanitizePastedTableSpans } from '../utils/richEditorSafeTablePaste'
import { splitFrontmatter } from '../utils/wikilinks'
import { richEditorBlockSelectionPluginKey } from './richEditorBlockSelectionExtension'

type RichNoteEditor = ReturnType<typeof useCreateBlockNote>

export interface AiNoteEditorSnapshot {
  readonly markdown: string
  readonly selectedText: string
  readonly hasSelection: boolean
  isCurrent(): boolean
  apply(markdown: string): boolean
}

function mutableRichView(editor: RichNoteEditor) {
  if (editor._tiptapEditor.isDestroyed || !editor.isEditable) return null
  const view = editor.prosemirrorView
  return view?.editable && view.dom.isConnected ? view : null
}

function richTextSelection(view: NonNullable<RichNoteEditor['prosemirrorView']>) {
  const { selection } = view.state
  if (richEditorBlockSelectionPluginKey.getState(view.state)) return null
  return selection instanceof TextSelection && selection.ranges.length === 1 ? selection : null
}

function pasteGeneratedMarkdown(editor: RichNoteEditor, markdown: string): void {
  const withMathTokens = preProcessMathMarkdown({ markdown })
  if (withMathTokens === markdown) {
    editor.pasteMarkdown(markdown)
    return
  }

  const markup = sanitizePastedTableSpans(markdownToHTML(withMathTokens))
  const blocks = injectMathInBlocks(editor.tryParseHTMLToBlocks(markup)) as Parameters<RichNoteEditor['blocksToFullHTML']>[0]
  editor.pasteHTML(editor.blocksToFullHTML(blocks), true)
}

export function captureRichAiNoteEditor(editor: RichNoteEditor, vaultPath?: string): AiNoteEditorSnapshot | null {
  const view = mutableRichView(editor)
  if (!view) return null
  const selection = richTextSelection(view)
  if (!selection) return null

  const { doc } = view.state
  const { from, to, empty } = selection
  const isCurrent = () => mutableRichView(editor) === view && view.state.doc === doc

  return {
    markdown: serializeRichEditorBodyToMarkdown(editor, vaultPath),
    selectedText: doc.textBetween(from, to, '\n'),
    hasSelection: !empty,
    isCurrent,
    apply(markdown) {
      if (!isCurrent()) return false
      view.dispatch(closeHistory(view.state.tr.setSelection(selection)))
      if (!isCurrent() || !view.state.selection.eq(selection)) return false
      pasteGeneratedMarkdown(editor, markdown)
      return view.state.doc !== doc
    },
  }
}

function isRawViewMutable(view: EditorView): boolean {
  return view.dom.isConnected && !view.state.readOnly && view.state.facet(EditorView.editable)
}

function rawSelection(view: EditorView) {
  return view.state.selection.ranges.length === 1 ? view.state.selection.main : null
}

export function captureRawAiNoteEditor(view: EditorView): AiNoteEditorSnapshot | null {
  if (!isRawViewMutable(view)) return null
  const selection = rawSelection(view)
  if (!selection) return null

  const { doc } = view.state
  const [frontmatter, body] = splitFrontmatter(doc.toString())
  if (!selection.empty && selection.from < frontmatter.length) return null

  const emptyHeading = selection.empty && body.trim() === '#'
  const from = emptyHeading ? frontmatter.length : Math.max(selection.from, frontmatter.length)
  const to = emptyHeading ? doc.length : Math.max(selection.to, frontmatter.length)
  const needsSeparator = frontmatter.length > 0 && !frontmatter.endsWith('\n')
  const isCurrent = () => isRawViewMutable(view) && view.state.doc === doc

  return {
    markdown: body,
    selectedText: selection.empty ? '' : doc.sliceString(from, to),
    hasSelection: !selection.empty,
    isCurrent,
    apply(markdown) {
      if (!isCurrent()) return false
      const text = needsSeparator && markdown ? `\n${markdown}` : markdown
      const insert = text.replace(/\r?\n/g, view.state.lineBreak)
      view.dispatch({ changes: { from, to, insert }, userEvent: 'input.paste' })
      return view.state.doc !== doc
    },
  }
}

export function aiNoteEditorSelectionPoint(
  editor: RichNoteEditor,
  rawView: EditorView | null,
): { left: number; top: number } | null {
  if (rawView) {
    if (!isRawViewMutable(rawView)) return null
    const selection = rawSelection(rawView)
    if (!selection || selection.empty || !rawView.state.doc.sliceString(selection.from, selection.to).trim()) return null
    const [frontmatter] = splitFrontmatter(rawView.state.doc.toString())
    if (selection.from < frontmatter.length) return null
    const point = rawView.coordsAtPos(selection.to)
    return point && { left: point.left, top: point.top }
  }

  const view = mutableRichView(editor)
  if (!view) return null
  const selection = richTextSelection(view)
  if (!selection || selection.empty || !view.state.doc.textBetween(selection.from, selection.to, '\n').trim()) return null
  const { left, top } = view.coordsAtPos(selection.to)
  return { left, top }
}
