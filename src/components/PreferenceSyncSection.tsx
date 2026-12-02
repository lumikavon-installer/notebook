import { useCallback, useEffect, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import type { createTranslator } from '../lib/i18n'
import { trackPreferenceSync } from '../lib/productAnalytics'
import { SectionHeading, SettingsGroup, SettingsRow, SettingsSwitchRow } from './SettingsControls'
import { Button } from './ui/button'

interface SyncStatus {
  registered: boolean
  enabled: boolean
  auto_sync: boolean
  manager_auto_sync: boolean
  last_synced_at: string | null
  error_code: string | null
  running: boolean
}

export function PreferenceSyncSection({ t }: { t: ReturnType<typeof createTranslator> }) {
  const [status, setStatus] = useState<SyncStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const refresh = useCallback(async () => {
    try { setStatus(await invoke<SyncStatus>('preference_sync_status')) }
    catch { setStatus(null) }
  }, [])
  useEffect(() => {
    let cancelled = false
    let timer: number | undefined
    const poll = async () => {
      await refresh()
      if (!cancelled) timer = window.setTimeout(() => { void poll() }, 10000)
    }
    if (!busy) void poll()
    return () => { cancelled = true; window.clearTimeout(timer) }
  }, [busy, refresh])
  const run = async (command: string, enabled?: boolean) => {
    setBusy(true)
    try {
      const next = await invoke<SyncStatus>(command, enabled === undefined ? undefined : { enabled })
      setStatus(next)
      setFailed(false)
      if (command === 'preference_sync_now') trackPreferenceSync(next.error_code ? 'failure' : 'success')
    } catch (error) {
      setFailed(true)
      if (error === 'AGENT_UNAVAILABLE') setStatus(null)
      if (command === 'preference_sync_now') trackPreferenceSync('failure')
    } finally { setBusy(false) }
  }
  const unavailable = !status || status.error_code === 'AGENT_UNAVAILABLE'
  const problem = failed || !!status?.error_code
  return <>
    <SectionHeading title={t('settings.preferenceSync.title')} />
    <SettingsGroup>
      <SettingsRow label={t('noteList.sort.status')} description={t('settings.preferenceSync.description')}>
        <span role="status" className="text-sm">{t(busy || status?.running ? 'ai.workspace.status.running' : unavailable ? 'settings.preferenceSync.unavailable' : !status?.registered ? 'ai.panel.status.checking' : problem ? 'ai.workspace.status.error' : 'settings.preferenceSync.ready')}</span>
      </SettingsRow>
      <SettingsSwitchRow label={t('settings.preferenceSync.enabled')} description={t('settings.preferenceSync.description')}
        checked={status?.enabled ?? false} disabled={busy || unavailable} onChange={(enabled) => { void run('preference_sync_set_enabled', enabled) }} />
      <SettingsSwitchRow label={t('settings.preferenceSync.automatic')} description={t('settings.preferenceSync.automaticDescription')}
        checked={status?.auto_sync ?? false} disabled={busy || unavailable} onChange={(enabled) => { void run('preference_sync_set_auto', enabled) }} />
      {status?.auto_sync && !status.manager_auto_sync && <p className="px-4 py-3 text-xs text-muted-foreground">{t('settings.preferenceSync.schedulerOff')}</p>}
      <SettingsRow label={t('settings.preferenceSync.lastSync')} description={status?.last_synced_at ? new Date(status.last_synced_at).toLocaleString() : t('settings.preferenceSync.never')}>
        <Button variant="outline" disabled={busy || status?.running || unavailable || !status?.enabled} onClick={() => { void run('preference_sync_now') }}>{t('settings.preferenceSync.syncNow')}</Button>
      </SettingsRow>
    </SettingsGroup>
  </>
}
