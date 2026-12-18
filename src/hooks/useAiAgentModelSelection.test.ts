import { expect, it } from 'vitest'
import { AGENT_DEFAULT_MODEL_ID } from '../lib/aiAgentModels'
import { resolveAgentModelSelection } from './useAiAgentModelSelection'

const savedModelId = 'magpie/opus'
const openCodeSelection = {
  agentId: 'opencode',
  defaultLabel: 'Agent default',
  ready: true,
  selectedModelId: savedModelId,
} as const

it('uses the agent default while a saved model has no catalog to verify it', () => {
  expect(resolveAgentModelSelection({ ...openCodeSelection, catalog: {} })).toMatchObject({
    selectedId: AGENT_DEFAULT_MODEL_ID,
    streamModelId: undefined,
    unavailableModelId: null,
  })
})

it('marks a saved model unavailable when the agent reports a successful empty catalog', () => {
  expect(resolveAgentModelSelection({ ...openCodeSelection, catalog: { opencode: [] } })).toMatchObject({
    selectedId: AGENT_DEFAULT_MODEL_ID,
    streamModelId: undefined,
    unavailableModelId: savedModelId,
  })
})

it('preserves a saved OpenCode model while its provider is missing from the catalog', () => {
  const catalog = { opencode: [{ id: 'openai/gpt-5.4', label: 'GPT-5.4' }] }
  expect(resolveAgentModelSelection({ ...openCodeSelection, catalog })).toMatchObject({
    selectedId: AGENT_DEFAULT_MODEL_ID,
    streamModelId: undefined,
    unavailableModelId: null,
  })
})

it('marks a model unavailable when its provider is present with other models', () => {
  const catalog = { opencode: [{ id: 'magpie/sonnet', label: 'Magpie Sonnet' }] }
  expect(resolveAgentModelSelection({ ...openCodeSelection, catalog })).toMatchObject({
    unavailableModelId: savedModelId,
  })
})
