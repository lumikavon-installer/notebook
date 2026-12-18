import { act, renderHook, waitFor } from '@testing-library/react'
import { invoke } from '@tauri-apps/api/core'
import { beforeEach, expect, it, vi } from 'vitest'
import { useAiAgentModelCatalog } from './useAiAgentModelCatalog'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))
vi.mock('../mock-tauri', () => ({ isTauri: () => true }))

const openCodeModel = { id: 'magpie/opus', label: 'Magpie Opus' }
const invokeMock = vi.mocked(invoke)

beforeEach(() => {
  invokeMock.mockReset()
})

it('keeps discovered OpenCode models when a later response omits OpenCode', async () => {
  const codexModel = { id: 'gpt-5.6-sol', label: 'GPT-5.6 Sol' }
  invokeMock.mockResolvedValueOnce([{ agent: 'opencode', models: [openCodeModel] }])
  invokeMock.mockResolvedValueOnce([{ agent: 'codex', models: [codexModel] }])

  const { result, rerender } = renderHook(({ enabled }) => useAiAgentModelCatalog(enabled, '/vault'), {
    initialProps: { enabled: true },
  })
  await waitFor(() => expect(result.current.catalog.opencode).toEqual([openCodeModel]))

  rerender({ enabled: false })
  await act(async () => rerender({ enabled: true }))

  expect(result.current.catalog).toEqual({ codex: [codexModel], opencode: [openCodeModel] })
})

it('coalesces refreshes and keeps models through failure until a successful empty response', async () => {
  const pending = Promise.withResolvers<unknown>()
  invokeMock.mockReturnValueOnce(pending.promise)
  invokeMock.mockRejectedValueOnce(new Error('Model discovery failed'))
  invokeMock.mockResolvedValueOnce([{ agent: 'opencode', models: [] }])

  const { result } = renderHook(() => useAiAgentModelCatalog(true, '/vault'))
  expect(result.current.ready).toBe(false)
  act(() => {
    result.current.refresh()
    result.current.refresh()
  })
  expect(invokeMock).toHaveBeenCalledExactlyOnceWith('get_ai_agent_model_catalog', { vaultPath: '/vault' })

  await act(async () => pending.resolve([{ agent: 'opencode', models: [openCodeModel] }]))
  expect(result.current.ready).toBe(true)
  expect(result.current.catalog.opencode).toEqual([openCodeModel])

  await act(async () => result.current.refresh())
  expect(result.current.ready).toBe(true)
  expect(result.current.catalog.opencode).toEqual([openCodeModel])

  await act(async () => result.current.refresh())
  expect(result.current.catalog.opencode).toEqual([])
  expect(invokeMock).toHaveBeenCalledTimes(3)
})

it.each(['restores Magpie', 'confirms removal', 'cannot verify OpenCode'])(
  'keeps OpenCode options until a follow-up probe %s',
  async (outcome) => {
    const ordinary = { id: 'openai/gpt-5.4', label: 'GPT-5.4' }
    const confirmation = Promise.withResolvers<unknown>()
    invokeMock.mockResolvedValueOnce([{ agent: 'opencode', models: [ordinary, openCodeModel] }])
    invokeMock.mockResolvedValueOnce([{ agent: 'opencode', models: [ordinary] }])
    invokeMock.mockReturnValueOnce(confirmation.promise)

    const { result } = renderHook(() => useAiAgentModelCatalog(true, '/vault'))
    await waitFor(() => expect(result.current.catalog.opencode).toEqual([ordinary, openCodeModel]))
    await act(async () => result.current.refresh())

    expect(invokeMock).toHaveBeenCalledTimes(3)
    expect(result.current.catalog.opencode).toEqual([ordinary, openCodeModel])

    const models = outcome === 'confirms removal' ? [ordinary] : [ordinary, openCodeModel]
    const response = outcome === 'cannot verify OpenCode' ? [] : [{ agent: 'opencode', models }]
    await act(async () => confirmation.resolve(response))
    expect(result.current.catalog.opencode).toEqual(models)
  },
)

it('hides the previous vault catalog immediately and ignores its late refresh', async () => {
  const previousVaultRefresh = Promise.withResolvers<unknown>()
  const currentVaultRequest = Promise.withResolvers<unknown>()
  invokeMock.mockResolvedValueOnce([{ agent: 'opencode', models: [openCodeModel] }])
  invokeMock.mockReturnValueOnce(previousVaultRefresh.promise)
  invokeMock.mockReturnValueOnce(currentVaultRequest.promise)

  const { result, rerender } = renderHook(({ vaultPath }) => useAiAgentModelCatalog(true, vaultPath), {
    initialProps: { vaultPath: '/vault/first' },
  })
  await waitFor(() => expect(result.current.catalog.opencode).toEqual([openCodeModel]))
  act(() => result.current.refresh())
  rerender({ vaultPath: '/vault/second' })
  expect(result.current.catalog).toEqual({})
  expect(result.current.ready).toBe(false)
  expect(invokeMock).toHaveBeenLastCalledWith('get_ai_agent_model_catalog', { vaultPath: '/vault/second' })

  const otherModel = { id: 'magpie/sonnet', label: 'Magpie Sonnet' }
  await act(async () => currentVaultRequest.resolve([{ agent: 'opencode', models: [otherModel] }]))
  await act(async () => previousVaultRefresh.resolve([{ agent: 'opencode', models: [] }]))
  expect(result.current.catalog.opencode).toEqual([otherModel])
  expect(result.current.ready).toBe(true)
})
