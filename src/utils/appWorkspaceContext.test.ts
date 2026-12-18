import { describe, expect, it } from 'vitest'
import { noteWorkspaceContext } from './appWorkspaceContext'

const graph = { multiWorkspaceEnabled: false, graphVaults: undefined }
const switcher = { defaultWorkspacePath: null, loaded: true }

describe('note restoration readiness', () => {
  it('does not treat an idle loader as a completed initial scan', () => {
    const vault = { isLoading: false, hasCompletedInitialLoad: false, unavailableVaultPath: null }

    expect(noteWorkspaceContext({ graph, vault }, switcher, '/vault').noteLocationLoading).toBe(true)
    expect(noteWorkspaceContext({ graph, vault: { ...vault, hasCompletedInitialLoad: true } }, switcher, '/vault').noteLocationLoading).toBe(false)
  })

  it('waits for an unavailable vault before attempting to restore its note', () => {
    const vault = { isLoading: false, hasCompletedInitialLoad: true, unavailableVaultPath: '/vault' }

    expect(noteWorkspaceContext({ graph, vault }, switcher, '/vault').noteLocationLoading).toBe(true)
  })
})
