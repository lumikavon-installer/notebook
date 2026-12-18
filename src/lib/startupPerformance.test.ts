import { beforeEach, describe, expect, it, vi } from 'vitest'

const invoke = vi.hoisted(() => vi.fn())

vi.mock('@tauri-apps/api/core', () => ({ invoke }))
vi.mock('../mock-tauri', () => ({ isTauri: () => true }))
describe('startup performance milestones', () => {
  beforeEach(() => {
    vi.resetModules()
    performance.clearMarks()
    invoke.mockReset()
    invoke.mockResolvedValue(undefined)
  })

  it('records native-relative milestones for machine-readable startup traces', async () => {
    const startup = await import('./startupPerformance')

    startup.markStartupPhase('app_module_loaded')
    startup.markStartupPhase('vault_snapshot_received', 42)
    startup.markStartupPhase('app_interactive')
    await Promise.resolve()

    expect(invoke).toHaveBeenCalledWith('record_startup_milestone', {
      detail: null,
      name: 'app_module_loaded',
      rendererElapsedMs: expect.any(Number),
    })
    expect(invoke).toHaveBeenCalledWith('record_startup_milestone', {
      detail: 42,
      name: 'vault_snapshot_received',
      rendererElapsedMs: expect.any(Number),
    })
    expect(invoke).toHaveBeenCalledWith('record_startup_milestone', {
      detail: null,
      name: 'app_interactive',
      rendererElapsedMs: expect.any(Number),
    })
  })

  it('publishes browser-observable marks for the performance harness', async () => {
    const startup = await import('./startupPerformance')

    startup.markStartupPhase('app_interactive')
    startup.markStartupPhase('app_interactive')

    expect(performance.getEntriesByName('tolaria:app_interactive', 'mark')).toHaveLength(1)
    expect(invoke).toHaveBeenCalledOnce()
  })

  it('releases deferred startup work when its prerequisite phase arrives', async () => {
    const startup = await import('./startupPerformance')
    const ready = startup.waitForStartupPhase('app_interactive')
    let released = false
    void ready.then(() => { released = true })

    await Promise.resolve()
    expect(released).toBe(false)

    startup.markStartupPhase('app_interactive')
    await ready
    expect(released).toBe(true)
  })
})
