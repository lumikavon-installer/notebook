import { invoke } from '@tauri-apps/api/core'
import { useCallback } from 'react'
import { translate, type AppLocale } from '../lib/i18n'
import { isTauri, mockInvoke } from '../mock-tauri'

interface VaultMaintenanceOptions {
  appLocale?: AppLocale
  resolvedPath: string
  reloadVault: () => Promise<unknown>
  refreshVaultAiGuidance: () => Promise<unknown>
  setToastMessage: (message: string) => void
}

export function useAppVaultMaintenance({
  resolvedPath, reloadVault, refreshVaultAiGuidance, setToastMessage, appLocale = 'en',
}: VaultMaintenanceOptions) {
  const handleRepairVault = useCallback(async () => {
    if (!resolvedPath) return
    try {
      const tauriInvoke = isTauri() ? invoke : mockInvoke
      const msg = await tauriInvoke<string>('repair_vault', { vaultPath: resolvedPath })
      await reloadVault()
      await refreshVaultAiGuidance()
      setToastMessage(msg)
    } catch (err) {
      setToastMessage(`Failed to repair vault: ${err}`)
    }
  }, [refreshVaultAiGuidance, reloadVault, resolvedPath, setToastMessage])

  const restoreVaultAiGuidance = useCallback(async (successToast: string | null = translate(appLocale, 'ai.guidanceRestored')) => {
    if (!resolvedPath) return
    try {
      const tauriInvoke = isTauri() ? invoke : mockInvoke
      await tauriInvoke('restore_vault_ai_guidance', { vaultPath: resolvedPath })
      await reloadVault()
      await refreshVaultAiGuidance()
      if (successToast) setToastMessage(successToast)
    } catch (err) {
      setToastMessage(translate(appLocale, 'ai.guidanceRestoreFailed', { error: String(err) }))
    }
  }, [appLocale, refreshVaultAiGuidance, reloadVault, resolvedPath, setToastMessage])

  return { handleRepairVault, restoreVaultAiGuidance }
}
