import { writeEditorPosition, type EditorPosition, type EditorPositionMode } from './editorPositionStore'

const SAVE_INTERVAL_MS = 250
type SelectionOffsets = Pick<EditorPosition, 'anchor' | 'head'>

export function clampEditorSelection({ anchor, head }: SelectionOffsets, length: number): SelectionOffsets {
  return { anchor: Math.min(anchor, length), head: Math.min(head, length) }
}

export function restoreEditorScroll(
  scroll: Pick<HTMLElement, 'scrollTop' | 'scrollLeft'>,
  position: Pick<EditorPosition, 'scrollTop' | 'scrollLeft'>,
): void {
  scroll.scrollTop = position.scrollTop
  scroll.scrollLeft = position.scrollLeft
}

export function syncRestoredSelectionOnFocus(editable: HTMLElement, sync: () => void): () => void {
  let canceled = false
  const detach = () => {
    editable.removeEventListener('focus', onFocus)
    editable.removeEventListener('pointerdown', cancel, true)
  }
  const cancel = () => {
    canceled = true
    detach()
  }
  const onFocus = () => {
    detach()
    queueMicrotask(() => {
      if (!canceled && editable.ownerDocument.activeElement === editable) sync()
    })
  }
  // A pointer press places its own caret. Keyboard or programmatic focus uses the restored selection.
  editable.addEventListener('pointerdown', cancel, true)
  editable.addEventListener('focus', onFocus)
  return cancel
}

function positionsMatch(previous: EditorPosition | null, next: EditorPosition): boolean {
  return previous?.anchor === next.anchor && previous.head === next.head
    && previous.scrollTop === next.scrollTop && previous.scrollLeft === next.scrollLeft
}

export function trackEditorPosition(
  path: string,
  mode: EditorPositionMode,
  scroll: HTMLElement,
  readSelection: () => SelectionOffsets | null,
) {
  const readPosition = (): EditorPosition | null => {
    const selection = scroll.isConnected ? readSelection() : null
    if (!selection) return null
    const { anchor, head } = selection
    return { anchor, head, scrollTop: Math.max(0, scroll.scrollTop), scrollLeft: scroll.scrollLeft }
  }
  let previous = readPosition()
  let pending: EditorPosition | null = null
  let timer: number | undefined

  const flush = () => {
    window.clearTimeout(timer)
    timer = undefined
    if (!pending) return
    writeEditorPosition(path, mode, pending)
    pending = null
  }
  const capture = () => {
    const position = readPosition()
    if (!position || positionsMatch(previous, position)) return
    previous = pending = position
    timer ??= window.setTimeout(flush, SAVE_INTERVAL_MS)
  }
  const captureAndFlush = () => {
    capture()
    flush()
  }
  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') captureAndFlush()
  }

  scroll.addEventListener('scroll', capture, { passive: true })
  window.addEventListener('pagehide', captureAndFlush)
  document.addEventListener('visibilitychange', onVisibilityChange)
  return {
    capture,
    dispose() {
      scroll.removeEventListener('scroll', capture)
      window.removeEventListener('pagehide', captureAndFlush)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      captureAndFlush()
    },
  }
}
