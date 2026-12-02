import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { NoteList } from '../NoteList'
import { useVaultConfig } from '../../hooks/useVaultConfig'
import { buildNoteListProps, makeIndexedEntry, renderNoteList } from '../../test-utils/noteListTestUtils'
import { bindVaultConfigStore, getVaultConfig, resetVaultConfigStore } from '../../utils/vaultConfigStore'

const config = () => ({ ...getVaultConfig(), note_list_view: null })

afterEach(() => resetVaultConfigStore())

describe('note list presentation', () => {
  it('switches presentations, saves the preference, and restores it for each vault', () => {
    const save = vi.fn()
    bindVaultConfigStore(config(), save)
    const { unmount } = renderNoteList()

    expect(screen.getByRole('button', { name: 'Grid view' })).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(screen.getByRole('button', { name: 'Grid view' }))
    expect(screen.getByRole('button', { name: 'Grid view' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('note-list-grid')).toBeInTheDocument()
    expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ note_list_view: 'grid' }))

    const saved = save.mock.lastCall![0]
    act(() => bindVaultConfigStore(config(), vi.fn()))
    expect(screen.queryByTestId('note-list-grid')).not.toBeInTheDocument()
    unmount()
    bindVaultConfigStore(saved, vi.fn())
    renderNoteList()
    expect(screen.getByRole('button', { name: 'Grid view' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('keeps notes selectable and virtualizes rows in grid mode', () => {
    bindVaultConfigStore({ ...config(), note_list_view: 'grid' }, vi.fn())
    const entries = Array.from({ length: 1000 }, (_, index) => makeIndexedEntry(index))
    const { onReplaceActiveTab } = renderNoteList({ entries, selectedNote: entries[0] })
    expect(screen.getByTestId('note-list-grid')).toBeInTheDocument()
    expect(screen.getAllByRole('option').length).toBeLessThan(1000)
    fireEvent.click(screen.getByText('Note 1'))
    expect(onReplaceActiveTab).toHaveBeenCalledWith(entries[1])
  })

  it('restores the saved mode after reopening the same vault', async () => {
    const path = 'note-list-presentation-test-vault'
    const key = `laputa:vault-config:${path}`
    const { props } = buildNoteListProps()
    function Vault() {
      useVaultConfig(path)
      return <NoteList {...props} />
    }
    try {
      const { unmount } = render(<Vault />)
      fireEvent.click(screen.getByRole('button', { name: 'Grid view' }))
      expect(JSON.parse(localStorage.getItem(key)!)).toMatchObject({ note_list_view: 'grid' })
      unmount()
      render(<Vault />)
      await waitFor(() => expect(screen.getByRole('button', { name: 'Grid view' })).toHaveAttribute('aria-pressed', 'true'))
      fireEvent.click(screen.getByRole('button', { name: 'Grid view' }))
      expect(JSON.parse(localStorage.getItem(key)!)).toMatchObject({ note_list_view: 'list' })
    } finally {
      localStorage.removeItem(key)
    }
  })

  it('preserves arrow-key note selection in grid mode', async () => {
    bindVaultConfigStore({ ...config(), note_list_view: 'grid' }, vi.fn())
    const entries = [makeIndexedEntry(0), makeIndexedEntry(1), makeIndexedEntry(2)]
    const { onReplaceActiveTab } = renderNoteList({ entries, selectedNote: entries[0] })
    const list = screen.getByRole('listbox', { name: 'Notes' })
    act(() => list.focus())
    fireEvent.keyDown(list, { key: 'ArrowDown' })
    await waitFor(() => expect(onReplaceActiveTab).toHaveBeenCalledWith(entries[1]))
  })
})
