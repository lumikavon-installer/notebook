import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EDITOR_POSITION_STORAGE_KEY, readEditorPosition, writeEditorPosition } from './editorPositionStore'
import { useCodeMirror, type CodeMirrorCallbacks } from './useCodeMirror'

const rawPosition = { anchor: 90, head: 2, scrollTop: 250, scrollLeft: 80 }
const path = '/vault/first.md'

describe('durable CodeMirror position', () => {
  let container: HTMLDivElement
  let sidebar: HTMLButtonElement
  let callbacks: CodeMirrorCallbacks

  beforeEach(() => {
    localStorage.removeItem(EDITOR_POSITION_STORAGE_KEY)
    container = document.body.appendChild(document.createElement('div'))
    sidebar = document.body.appendChild(document.createElement('button'))
    sidebar.focus()
    callbacks = { onDocChange: vi.fn(), onCursorActivity: vi.fn(), onSave: vi.fn(), onEscape: () => false }
  })

  afterEach(() => {
    container.remove()
    sidebar.remove()
  })

  it('restores a backward selection with stale offsets and both scroll axes without focusing or editing', async () => {
    writeEditorPosition(path, 'raw', rawPosition)
    const { result } = renderHook(() => useCodeMirror({ current: container }, 'a\r\nbcd', callbacks, path, true))
    const view = result.current.current!

    expect(view.state.selection.main).toMatchObject({ anchor: 5, head: 2 })
    await waitFor(() => expect(view.scrollDOM.scrollTop).toBe(250))
    expect(view.scrollDOM.scrollLeft).toBe(80)
    expect(sidebar).toHaveFocus()
    expect(callbacks.onDocChange).not.toHaveBeenCalled()

    const syncSelection = vi.spyOn(view, 'focus')
    await act(async () => { view.contentDOM.focus({ preventScroll: true }) })
    expect(syncSelection).toHaveBeenCalledOnce()
    expect(view.state.selection.main).toMatchObject({ anchor: 5, head: 2 })
    expect(view.scrollDOM.scrollTop).toBe(250)
  })

  it('flushes scrolling on pagehide and a changed selection before switching documents', () => {
    const containerRef = { current: container }
    const { result, rerender } = renderHook(({ notePath, content }) => useCodeMirror(containerRef, content, callbacks, notePath, true), {
      initialProps: { notePath: path, content: 'first note' },
    })
    const first = result.current.current!
    const secondPath = '/vault/second.txt'
    writeEditorPosition(secondPath, 'raw', { ...rawPosition, anchor: 8 })

    first.scrollDOM.scrollTop = 180
    first.scrollDOM.scrollLeft = 47
    first.scrollDOM.dispatchEvent(new Event('scroll'))
    window.dispatchEvent(new Event('pagehide'))
    expect(readEditorPosition(path, 'raw')).toEqual({ anchor: 0, head: 0, scrollTop: 180, scrollLeft: 47 })

    act(() => first.dispatch({ selection: { anchor: 3, head: 1 } }))
    rerender({ notePath: secondPath, content: 'two' })
    expect(readEditorPosition(path, 'raw')).toEqual({ anchor: 3, head: 1, scrollTop: 180, scrollLeft: 47 })
    expect(result.current.current?.state.doc.toString()).toBe('two')
    expect(result.current.current?.state.selection.main).toMatchObject({ anchor: 3, head: 2 })
  })

  it('leaves the primary position alone in another window or when abandoned before restoration', () => {
    writeEditorPosition(path, 'raw', rawPosition)
    const containerRef = { current: container }
    const secondary = renderHook(() => useCodeMirror(containerRef, 'short', callbacks, path))
    act(() => secondary.result.current.current?.dispatch({ selection: { anchor: 1 } }))
    window.dispatchEvent(new Event('pagehide'))
    secondary.unmount()

    const loading = renderHook(() => useCodeMirror(containerRef, 'short', callbacks, path, true))
    window.dispatchEvent(new Event('pagehide'))
    loading.unmount()
    expect(readEditorPosition(path, 'raw')).toEqual(rawPosition)
  })
})
