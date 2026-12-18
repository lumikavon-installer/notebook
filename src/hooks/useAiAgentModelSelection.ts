import { useCallback, useEffect, useRef } from 'react'
import type { AiAgentId } from '../lib/aiAgents'
import {
  AGENT_DEFAULT_MODEL_ID,
  modelOptionsForAgent,
  modelProviderId,
  type AiAgentModelCatalog,
  type AiAgentModelOption,
} from '../lib/aiAgentModels'
import { preferredAgentModel, setPreferredAgentModel } from '../lib/aiAgentModelPreferences'

export interface AgentModelSelection {
  agentId: AiAgentId | null
  options: AiAgentModelOption[]
  selectedId: string
  streamModelId?: string
  unavailableModelId: string | null
}

interface ResolveAgentModelSelectionOptions {
  agentId: AiAgentId | null
  catalog: AiAgentModelCatalog
  defaultLabel: string
  ready: boolean
  selectedModelId: string | null
}

export function resolveAgentModelSelection({
  agentId,
  catalog,
  defaultLabel,
  ready,
  selectedModelId,
}: ResolveAgentModelSelectionOptions): AgentModelSelection {
  const discovered = agentId ? catalog[agentId] : undefined
  const provider = agentId === 'opencode' && selectedModelId ? modelProviderId(selectedModelId) : undefined
  const providerMissing = provider !== undefined && discovered !== undefined && discovered.length > 0
    && !discovered.some(({ id }) => modelProviderId(id) === provider)
  const verifiedSelection = ready && discovered !== undefined && !providerMissing ? selectedModelId : null
  const modelAvailable = discovered?.some((option) => option.id === verifiedSelection)
  const streamModelId = modelAvailable ? verifiedSelection ?? undefined : undefined
  return {
    agentId,
    options: agentId ? modelOptionsForAgent(agentId, discovered ?? [], defaultLabel) : [],
    selectedId: streamModelId ?? AGENT_DEFAULT_MODEL_ID,
    streamModelId,
    unavailableModelId: modelAvailable ? null : verifiedSelection,
  }
}

interface UseAiAgentModelActionsOptions {
  addLocalMarker: (message: string) => void
  disabled: boolean
  fallbackMessage: string
  onSelectModel: (modelId: string | null, agentId?: AiAgentId) => void
  selection: AgentModelSelection
}

export function useAiAgentModelActions({
  addLocalMarker,
  disabled,
  fallbackMessage,
  onSelectModel,
  selection,
}: UseAiAgentModelActionsOptions): (agentId: AiAgentId, modelId: string) => void {
  const fallbackModelRef = useRef<string | null>(null)
  useEffect(() => {
    if (!selection.agentId || !selection.unavailableModelId) {
      fallbackModelRef.current = null
      return
    }
    if (fallbackModelRef.current === selection.unavailableModelId) return
    fallbackModelRef.current = selection.unavailableModelId
    if (preferredAgentModel(selection.agentId) === selection.unavailableModelId) {
      setPreferredAgentModel(selection.agentId, null)
    }
    onSelectModel(null)
    addLocalMarker(fallbackMessage)
  }, [addLocalMarker, fallbackMessage, onSelectModel, selection.agentId, selection.unavailableModelId])

  return useCallback((agentId: AiAgentId, modelId: string) => {
    if (disabled) return
    const normalized = modelId.trim() || null
    setPreferredAgentModel(agentId, normalized)
    onSelectModel(normalized, agentId)
  }, [disabled, onSelectModel])
}
