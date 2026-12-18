import { afterEach, expect, it, vi } from 'vitest'
import { logNativeMobileUpdateProof } from './nativeMobileUpdateProbe'

afterEach(() => vi.restoreAllMocks())

it('logs safe update identity only in the isolated OTA validation channel', () => {
  const log = vi.spyOn(console, 'info').mockImplementation(() => {})
  const updates = {
    isEnabled: true, updateId: '34393854-9cc5-44b2-8888-876543210abc', runtimeVersion: 'a'.repeat(40),
    channel: 'ota-validation', isEmbeddedLaunch: true, isEmergencyLaunch: false,
  }
  logNativeMobileUpdateProof('embedded-a', updates)
  expect(log).toHaveBeenCalledExactlyOnceWith(`TOLARIA_MOBILE_OTA_PROOF ${JSON.stringify({
    marker: 'embedded-a', updateId: updates.updateId, runtime: updates.runtimeVersion,
    channel: 'ota-validation', source: 'embedded', emergency: 'false',
  })}`)
  log.mockClear()
  logNativeMobileUpdateProof('/Users/private/vault', updates)
  logNativeMobileUpdateProof({ toString: () => 'embedded-a', private: 'vault' }, updates)
  logNativeMobileUpdateProof('embedded-a', { ...updates, channel: 'alpha' })
  expect(log).not.toHaveBeenCalled()
})
