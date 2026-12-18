import { afterEach, describe, it, expect, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { readFeatureFlag, setFeatureFlagReleaseChannel, useFeatureFlag } from './useFeatureFlag'

describe('useFeatureFlag', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    localStorage.removeItem('ff_example_flag')
    localStorage.removeItem('ff_graph_layout')
    setFeatureFlagReleaseChannel('stable')
  })

  it.each(['stable', 'beta', 'internal', null])('uses stable defaults for channel %s', (channel) => {
    setFeatureFlagReleaseChannel(channel)
    expect(readFeatureFlag('example_flag')).toBe(false)
    expect(readFeatureFlag('graph_layout')).toBe(false)
  })

  it('uses alpha defaults with local overrides in either direction', () => {
    setFeatureFlagReleaseChannel('alpha')
    expect(readFeatureFlag('example_flag')).toBe(true)
    expect(readFeatureFlag('graph_layout')).toBe(false)

    localStorage.setItem('ff_example_flag', 'false')
    localStorage.setItem('ff_graph_layout', 'true')
    expect(readFeatureFlag('example_flag')).toBe(false)
    expect(readFeatureFlag('graph_layout')).toBe(true)
  })

  it('returns false for example_flag by default', () => {
    vi.spyOn(globalThis, 'localStorage', 'get').mockReturnValue({
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {},
      clear: () => {},
      length: 0,
      key: () => null,
    })
    const { result } = renderHook(() => useFeatureFlag('example_flag'))
    expect(result.current).toBe(false)
    vi.restoreAllMocks()
  })

  it('returns true when localStorage override is set to "true"', () => {
    vi.spyOn(globalThis, 'localStorage', 'get').mockReturnValue({
      getItem: (key: string) => key === 'ff_example_flag' ? 'true' : null,
      setItem: () => {},
      removeItem: () => {},
      clear: () => {},
      length: 0,
      key: () => null,
    })
    const { result } = renderHook(() => useFeatureFlag('example_flag'))
    expect(result.current).toBe(true)
    vi.restoreAllMocks()
  })

  it('returns false when localStorage override is set to "false"', () => {
    vi.spyOn(globalThis, 'localStorage', 'get').mockReturnValue({
      getItem: (key: string) => key === 'ff_example_flag' ? 'false' : null,
      setItem: () => {},
      removeItem: () => {},
      clear: () => {},
      length: 0,
      key: () => null,
    })
    const { result } = renderHook(() => useFeatureFlag('example_flag'))
    expect(result.current).toBe(false)
    vi.restoreAllMocks()
  })

  it('ignores non-boolean localStorage values (treats as false)', () => {
    vi.spyOn(globalThis, 'localStorage', 'get').mockReturnValue({
      getItem: (key: string) => key === 'ff_example_flag' ? 'maybe' : null,
      setItem: () => {},
      removeItem: () => {},
      clear: () => {},
      length: 0,
      key: () => null,
    })
    const { result } = renderHook(() => useFeatureFlag('example_flag'))
    expect(result.current).toBe(false)
    vi.restoreAllMocks()
  })

  it('falls back to default when localStorage throws', () => {
    vi.spyOn(globalThis, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('localStorage disabled')
    })
    const { result } = renderHook(() => useFeatureFlag('example_flag'))
    expect(result.current).toBe(false)
    vi.restoreAllMocks()
  })
})
