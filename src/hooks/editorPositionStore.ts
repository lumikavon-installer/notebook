import { normalizeNotePathForIdentity } from '../utils/notePathIdentity'

export const EDITOR_POSITION_STORAGE_KEY = 'tolaria:editor-positions-v1'
const MAX_ENTRIES = 128
const MAX_STORAGE_LENGTH = 256 * 1024

export type EditorPositionMode = 'raw' | 'rich'
export interface EditorPosition {
  anchor: number
  head: number
  scrollTop: number
  scrollLeft: number
}

type StoredPosition = EditorPosition & { path: string; mode: EditorPositionMode }

function parsePosition(value: unknown): EditorPosition | null {
  if (typeof value !== 'object' || value === null) return null
  const { anchor, head, scrollTop, scrollLeft } = value as Partial<EditorPosition>
  if (typeof anchor !== 'number' || !Number.isSafeInteger(anchor) || anchor < 0) return null
  if (typeof head !== 'number' || !Number.isSafeInteger(head) || head < 0) return null
  if (typeof scrollTop !== 'number' || !Number.isFinite(scrollTop) || scrollTop < 0) return null
  if (typeof scrollLeft !== 'number' || !Number.isFinite(scrollLeft)) return null
  return { anchor, head, scrollTop, scrollLeft }
}

function readStoredPositions(): StoredPosition[] {
  try {
    const stored = localStorage.getItem(EDITOR_POSITION_STORAGE_KEY)
    if (!stored || stored.length > MAX_STORAGE_LENGTH) return []
    const rows: unknown = JSON.parse(stored)
    if (!Array.isArray(rows)) return []
    const positions: StoredPosition[] = []
    for (const row of rows) {
      const position = parsePosition(row)
      if (!position || typeof row.path !== 'string' || !row.path || (row.mode !== 'raw' && row.mode !== 'rich')) continue
      positions.push({ ...position, path: normalizeNotePathForIdentity(row.path), mode: row.mode })
      if (positions.length === MAX_ENTRIES) break
    }
    return positions
  } catch {
    return []
  }
}

export function readEditorPosition(notePath: string, mode: EditorPositionMode): EditorPosition | null {
  const path = normalizeNotePathForIdentity(notePath)
  const position = readStoredPositions().find((entry) => entry.path === path && entry.mode === mode)
  if (!position) return null
  const { anchor, head, scrollTop, scrollLeft } = position
  return { anchor, head, scrollTop, scrollLeft }
}

export function writeEditorPosition(notePath: string, mode: EditorPositionMode, position: EditorPosition): void {
  const path = normalizeNotePathForIdentity(notePath)
  const coordinates = parsePosition(position)
  if (!path || !coordinates) return

  const recent = readStoredPositions().filter((entry) => entry.path !== path || entry.mode !== mode)
  const rows = [{ path, mode, ...coordinates }, ...recent.slice(0, MAX_ENTRIES - 1)]
  const packed = []
  let length = 2
  for (const row of rows) {
    const serialized = JSON.stringify(row)
    length += serialized.length + (packed.length ? 1 : 0)
    if (length > MAX_STORAGE_LENGTH) break
    packed.push(serialized)
  }
  if (packed.length === 0) return
  try {
    localStorage.setItem(EDITOR_POSITION_STORAGE_KEY, `[${packed.join(',')}]`)
  } catch {
    // Storage may be disabled or full.
  }
}
