import { beforeEach, describe, expect, it, vi } from 'vitest'
import { EDITOR_POSITION_STORAGE_KEY, readEditorPosition, writeEditorPosition } from './editorPositionStore'

const position = { anchor: 9, head: 2, scrollTop: 356.5, scrollLeft: -12 }

describe('editor position storage', () => {
  beforeEach(() => localStorage.removeItem(EDITOR_POSITION_STORAGE_KEY))

  it('stores independent positions for each canonical path and editor mode', () => {
    writeEditorPosition('C:\\Vault\\First.md', 'raw', position)
    writeEditorPosition('C:/Vault/First.md', 'rich', { ...position, anchor: 8 })
    writeEditorPosition('/other/First.md', 'raw', { ...position, anchor: 3 })

    expect(readEditorPosition('C:/Vault/First.md', 'raw')).toEqual(position)
    expect(readEditorPosition('C:/Vault/First.md', 'rich')?.anchor).toBe(8)
    expect(readEditorPosition('/other/First.md', 'raw')?.anchor).toBe(3)
    expect(readEditorPosition('C:/Vault/Second.md', 'raw')).toBeNull()
  })

  it('evicts older entries and saves only the declared numeric coordinates', () => {
    const positionWithContent = { ...position, content: 'private note body' }
    writeEditorPosition('/keep.md', 'rich', positionWithContent)
    writeEditorPosition('/evict.md', 'rich', position)
    for (let index = 0; index < 126; index++) {
      writeEditorPosition(`/note-${index}.md`, 'raw', position)
    }
    writeEditorPosition('/keep.md', 'rich', positionWithContent)
    writeEditorPosition('/new.md', 'raw', position)

    expect(readEditorPosition('/keep.md', 'rich')).toEqual(position)
    expect(readEditorPosition('/evict.md', 'rich')).toBeNull()
    expect(localStorage.getItem(EDITOR_POSITION_STORAGE_KEY)).not.toContain('private note body')
  })

  it('ignores malformed coordinates and recovers from invalid JSON', () => {
    localStorage.setItem(EDITOR_POSITION_STORAGE_KEY, '{broken')
    expect(readEditorPosition('/note.md', 'raw')).toBeNull()
    writeEditorPosition('/note.md', 'raw', position)
    const rows = JSON.parse(localStorage.getItem(EDITOR_POSITION_STORAGE_KEY)!)
    rows.unshift({ ...rows[0], anchor: '12', scrollTop: -1 })
    localStorage.setItem(EDITOR_POSITION_STORAGE_KEY, JSON.stringify(rows))
    writeEditorPosition('/note.md', 'raw', { ...position, head: Number.POSITIVE_INFINITY })
    expect(readEditorPosition('/note.md', 'raw')).toEqual(position)
  })

  it('allows editing when renderer storage is unavailable', () => {
    const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('Access denied') })
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Access denied') })
    try {
      expect(readEditorPosition('/note.md', 'rich')).toBeNull()
      expect(() => writeEditorPosition('/note.md', 'rich', position)).not.toThrow()
    } finally {
      getItem.mockRestore()
      setItem.mockRestore()
    }
  })
})
