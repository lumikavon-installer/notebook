import type { useAppWorkspaceRuntime } from '../hooks/useAppWorkspaceRuntime'
import type { useAppVaultStartup } from '../hooks/useAppVaultStartup'

type WorkspaceRuntime = ReturnType<typeof useAppWorkspaceRuntime>
type VaultSwitcher = ReturnType<typeof useAppVaultStartup>['vaultSwitcher']

export function noteWorkspaceContext(
  { graph, vault }: {
    graph: Pick<WorkspaceRuntime['graph'], 'multiWorkspaceEnabled' | 'graphVaults'>
    vault: Pick<WorkspaceRuntime['vault'], 'isLoading' | 'hasCompletedInitialLoad' | 'unavailableVaultPath'>
  },
  { defaultWorkspacePath, loaded }: Pick<VaultSwitcher, 'defaultWorkspacePath' | 'loaded'>,
  resolvedPath: string,
) {
  return {
    noteCreationScope: {
      defaultWorkspacePath: graph.multiWorkspaceEnabled ? defaultWorkspacePath : null,
      vaults: graph.graphVaults ?? [],
    },
    noteLocationLoading: vault.isLoading || !vault.hasCompletedInitialLoad || Boolean(vault.unavailableVaultPath)
      || !loaded || !resolvedPath,
  }
}

export function workspaceGitAvailability(
  { automaticGitEnabled, gitFeaturesEnabled, setup }: WorkspaceRuntime['git'],
  repositoryPaths: string[],
) {
  return {
    canAutoSync: automaticGitEnabled && setup.gitRepoState === 'ready',
    automaticVaultPaths: automaticGitEnabled ? repositoryPaths : [],
    isGitVault: gitFeaturesEnabled && setup.gitRepoState !== 'missing',
  }
}
