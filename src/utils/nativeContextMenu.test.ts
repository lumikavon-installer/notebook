import { describe, expect, it } from 'vitest'
import { installNativeContextMenuSuppression } from './nativeContextMenu'

describe('native context menu suppression', () => {
  it('blocks the native menu while allowing whiteboards to handle the event first', () => {
    const root = document.createElement('div')
    const whiteboard = document.createElement('div')
    whiteboard.className = 'tldraw-whiteboard'
    root.appendChild(whiteboard)
    document.body.appendChild(root)
    const remove = installNativeContextMenuSuppression(document)
    let preventedOnWhiteboard = true
    whiteboard.addEventListener('contextmenu', (event) => { preventedOnWhiteboard = event.defaultPrevented })

    const normal = new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
    root.dispatchEvent(normal)
    const drawing = new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
    whiteboard.dispatchEvent(drawing)

    expect(normal.defaultPrevented).toBe(true)
    expect(preventedOnWhiteboard).toBe(false)
    expect(drawing.defaultPrevented).toBe(true)
    remove()
    root.remove()
  })
})
