import { renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { isTauri } from '../mock-tauri'
import { useStartupScreenState } from './useStartupScreenState'

vi.mock('../mock-tauri', () => ({ isTauri: vi.fn() }))

const vaultPath = 'D:\\@note'
const readyOptions: Parameters<typeof useStartupScreenState>[0] = {
  aiAgentsPromptVisible: false,
  isNoteWindow: false,
  onboardingState: { status: 'ready', vaultPath },
  runtimeMissingVaultPath: null,
  selectedVaultPath: null,
  settingsLoaded: true,
  showMcpSetupDialog: false,
  vaultIsLoading: false,
  vaultSwitcher: { allVaults: [{ path: vaultPath }], loaded: true, vaultPath },
}

afterEach(() => vi.restoreAllMocks())

it('skips fresh start on native Windows while keeping recovery available', () => {
  vi.mocked(isTauri).mockReturnValue(true)
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')
  const { result, rerender } = renderHook(useStartupScreenState, { initialProps: readyOptions })

  expect(result.current.shouldResumeFreshStartOnboarding).toBe(false)
  expect(result.current.shouldShowStartupScreen).toBe(false)

  rerender({ ...readyOptions, onboardingState: { status: 'vault-missing' } })
  expect(result.current.shouldShowStartupScreen).toBe(true)

  rerender({ ...readyOptions, runtimeMissingVaultPath: vaultPath })
  expect(result.current.shouldShowStartupScreen).toBe(true)
})

it('still resumes fresh start in the Windows browser mock', () => {
  vi.mocked(isTauri).mockReturnValue(false)
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')
  const { result } = renderHook(() => useStartupScreenState(readyOptions))

  expect(result.current.shouldResumeFreshStartOnboarding).toBe(true)
})
