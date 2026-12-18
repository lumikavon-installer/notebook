import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { isTauri, mockInvoke } from '../mock-tauri'
import {
  catalogFromCapabilities,
  modelProviderId,
  type AiAgentModelCatalog,
} from '../lib/aiAgentModels'

const EMPTY_CATALOG: AiAgentModelCatalog = {}

function requestCatalog(vaultPath: string): Promise<AiAgentModelCatalog> {
  const request = isTauri() ? invoke : mockInvoke
  return request<unknown>('get_ai_agent_model_catalog', { vaultPath })
    .then(catalogFromCapabilities)
    .catch(() => EMPTY_CATALOG)
}

function omitsOpenCodeProvider(previous: AiAgentModelCatalog, next: AiAgentModelCatalog): boolean {
  if (!previous.opencode?.length || !next.opencode?.length) return false
  const providers = new Set(next.opencode.map(({ id }) => modelProviderId(id)))
  return previous.opencode.some(({ id }) => {
    const provider = modelProviderId(id)
    return provider !== undefined && !providers.has(provider)
  })
}

export function useAiAgentModelCatalog(enabled: boolean, vaultPath: string) {
  const scope = useMemo(() => ({ vaultPath }), [vaultPath])
  const [loaded, setLoaded] = useState<{ scope: typeof scope; catalog: AiAgentModelCatalog } | null>(null)
  const lastLoaded = useRef<typeof loaded>(null)
  const pendingScope = useRef<typeof scope | null>(null)

  const refresh = useCallback(() => {
    if (!enabled || pendingScope.current === scope) return
    pendingScope.current = scope
    void requestCatalog(scope.vaultPath).then(async (catalog) => {
      if (pendingScope.current !== scope) return
      const previous = lastLoaded.current?.scope === scope ? lastLoaded.current.catalog : EMPTY_CATALOG
      const next = { ...previous, ...catalog }

      if (omitsOpenCodeProvider(previous, catalog)) {
        // An OpenCode provider can register its models after the first snapshot.
        const confirmation = await requestCatalog(scope.vaultPath)
        if (pendingScope.current !== scope) return
        Object.assign(next, confirmation, { opencode: confirmation.opencode ?? previous.opencode })
      }

      const snapshot = { scope, catalog: next }
      pendingScope.current = null
      lastLoaded.current = snapshot
      setLoaded(snapshot)
    })
  }, [enabled, scope])

  useEffect(() => {
    refresh()
  }, [refresh])

  const current = loaded?.scope === scope ? loaded : null
  return { catalog: current?.catalog ?? EMPTY_CATALOG, ready: current !== null, refresh }
}
