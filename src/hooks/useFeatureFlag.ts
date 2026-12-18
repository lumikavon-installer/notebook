import { normalizeReleaseChannel, type ReleaseChannel } from '../lib/releaseChannel'

export type FeatureFlagName = 'example_flag' | 'graph_layout'

let featureFlagReleaseChannel: ReleaseChannel = 'stable'

export function setFeatureFlagReleaseChannel(channel: string | null | undefined): void {
  featureFlagReleaseChannel = normalizeReleaseChannel(channel)
}

function storedOverride(flag: FeatureFlagName): boolean | null {
  try {
    const override = localStorage.getItem(`ff_${flag}`)
    return override === null ? null : override === 'true'
  } catch {
    // localStorage may be unavailable in some contexts
    return null
  }
}

/** Reads a flag outside React (registries, command builders); the hook below is the React entry point. */
export function readFeatureFlag(flag: FeatureFlagName): boolean {
  return storedOverride(flag) ?? (featureFlagReleaseChannel === 'alpha' && flag !== 'graph_layout')
}

export function useFeatureFlag(flag: FeatureFlagName): boolean {
  return readFeatureFlag(flag)
}
