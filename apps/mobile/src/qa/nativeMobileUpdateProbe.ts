type ExpoUpdateState = Pick<typeof import('expo-updates'),
  'isEnabled' | 'updateId' | 'runtimeVersion' | 'channel' | 'isEmbeddedLaunch' | 'isEmergencyLaunch'>

export function logNativeMobileUpdateProof(marker: unknown, updates: ExpoUpdateState) {
  if (updates.channel !== 'ota-validation') return
  if (typeof marker !== 'string' || !['embedded-a', 'update-b', 'wrong-runtime', 'rollback'].includes(marker)) return
  console.info(`TOLARIA_MOBILE_OTA_PROOF ${JSON.stringify({
    marker,
    updateId: identifier(updates.updateId, /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/),
    runtime: identifier(updates.runtimeVersion, /^[a-f0-9]{40,64}$/),
    channel: updates.channel,
    source: launchSource(updates),
    emergency: String(updates.isEmergencyLaunch),
  })}`)
}

function identifier(value: string | null | undefined, pattern: RegExp) {
  return value && pattern.test(value) ? value : 'unknown'
}

function launchSource(updates: ExpoUpdateState) {
  if (!updates.isEnabled) return 'disabled'
  return updates.isEmbeddedLaunch ? 'embedded' : 'downloaded'
}
