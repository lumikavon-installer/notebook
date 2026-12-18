import { act, renderHook } from '@testing-library/react'
import { Schema } from '@tiptap/pm/model'
import { EditorState, TextSelection } from '@tiptap/pm/state'
import { EditorView } from '@tiptap/pm/view'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EDITOR_POSITION_STORAGE_KEY, readEditorPosition, writeEditorPosition } from './editorPositionStore'
import { useRichEditorPosition } from './useRichEditorPosition'

const schema = new Schema({ nodes: { doc: { content: 'paragraph+' }, paragraph: { content: 'text*', toDOM: () => ['p', 0] }, text: {} } })
const richPosition = { anchor: 99, head: 2, scrollTop: 450, scrollLeft: 25 }
const firstPath = '/vault/first.md'
const secondPath = '/vault/second.md'

describe('durable rich editor position', () => {
  let scroll: HTMLDivElement
  let sidebar: HTMLButtonElement
  let view: EditorView
  let ownedPath: string | null
  let swapVersion: number
  let editor: Parameters<typeof useRichEditorPosition>[0]['editor']
  const listeners = new Set<() => void>()
  const editorPositionVersion = (path: string) => path === ownedPath ? swapVersion : null

  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.removeItem(EDITOR_POSITION_STORAGE_KEY)
    scroll = document.body.appendChild(document.createElement('div'))
    scroll.className = 'editor-scroll-area'
    sidebar = document.body.appendChild(document.createElement('button'))
    sidebar.focus()
    ownedPath = null
    swapVersion = 0
    view = new EditorView(scroll, {
      state: EditorState.create({ doc: schema.node('doc', null, [schema.node('paragraph', null, schema.text('short'))]) }),
      dispatchTransaction(transaction) {
        expect(transaction.scrolledIntoView).toBe(false)
        view.updateState(view.state.apply(transaction))
        listeners.forEach(listener => listener())
      },
    })
    editor = {
      prosemirrorView: view,
      onSelectionChange: (callback) => {
        listeners.add(callback)
        return () => { listeners.delete(callback) }
      },
    }
  })

  afterEach(() => {
    view.destroy()
    scroll.remove()
    sidebar.remove()
    listeners.clear()
  })

  function renderPosition(path: string) {
    return renderHook(({ path, version }) => useRichEditorPosition({ editor, path, version, editorPositionVersion }), {
      initialProps: { path, version: 0 },
    })
  }

  it('restores only after the requested document is ready and preserves the reading position', async () => {
    writeEditorPosition(firstPath, 'rich', richPosition)
    const { rerender } = renderPosition(firstPath)
    act(() => vi.advanceTimersByTime(20))
    window.dispatchEvent(new Event('pagehide'))
    expect(view.state.selection.anchor).toBe(1)
    expect(readEditorPosition(firstPath, 'rich')).toEqual(richPosition)

    ownedPath = firstPath
    swapVersion++
    rerender({ path: firstPath, version: swapVersion })
    act(() => vi.advanceTimersByTime(20))
    expect(view.state.selection).toMatchObject({ anchor: 6, head: 2 })
    expect(scroll.scrollTop).toBe(450)
    expect(scroll.scrollLeft).toBe(25)
    expect(sidebar).toHaveFocus()

    const syncSelection = vi.spyOn(view, 'focus')
    await act(async () => { view.dom.focus({ preventScroll: true }) })
    expect(syncSelection).toHaveBeenCalledOnce()
    const selection = window.getSelection()!
    expect(view.posAtDOM(selection.anchorNode!, selection.anchorOffset)).toBe(6)
    expect(view.posAtDOM(selection.focusNode!, selection.focusOffset)).toBe(2)
    expect(scroll.scrollTop).toBe(450)
  })

  it('flushes the previous tab and ignores selection or scroll during a new content swap', () => {
    ownedPath = firstPath
    const { rerender } = renderPosition(firstPath)
    act(() => vi.advanceTimersByTime(20))
    act(() => view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 4, 2))))
    scroll.scrollTop = 155
    scroll.dispatchEvent(new Event('scroll'))

    ownedPath = null
    rerender({ path: secondPath, version: swapVersion })
    scroll.scrollTop = 0
    act(() => view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1))))
    window.dispatchEvent(new Event('pagehide'))
    expect(readEditorPosition(firstPath, 'rich')).toEqual({ anchor: 4, head: 2, scrollTop: 155, scrollLeft: 0 })
    expect(readEditorPosition(secondPath, 'rich')).toBeNull()
  })

  it('lets a pointer press place its own caret when the editor gets focus', async () => {
    writeEditorPosition(firstPath, 'rich', richPosition)
    ownedPath = firstPath
    renderPosition(firstPath)
    act(() => vi.advanceTimersByTime(20))
    const syncSelection = vi.spyOn(view, 'focus')

    await act(async () => {
      view.dom.dispatchEvent(new Event('pointerdown', { bubbles: true }))
      view.dom.focus({ preventScroll: true })
    })

    expect(syncSelection).not.toHaveBeenCalled()
  })
})
