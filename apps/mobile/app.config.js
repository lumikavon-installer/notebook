/* global module, process, require */
const { easProjectId, updateConfiguration } = require('./updates.config.js')

module.exports = ({ config }) => ({
  ...config,
  owner: 'refactoring',
  runtimeVersion: { policy: 'fingerprint' },
  updates: updateConfiguration(process.env.TOLARIA_BUILD_PROFILE, process.env.TOLARIA_UPDATE_CHANNEL),
  plugins: [...(config.plugins || []), ['expo-build-properties', { ios: { enableSceneSupport: true } }]],
  ios: iosBuildConfiguration(config.ios),
  android: androidBuildConfiguration(config.android),
  extra: {
    ...config.extra,
    eas: { ...config.extra?.eas, projectId: easProjectId },
  },
})

function iosBuildConfiguration(ios) {
  const profile = process.env.TOLARIA_BUILD_PROFILE
  if (profile === undefined || profile === 'development') return ios
  if (profile === 'ota-validation') return { ...ios, bundleIdentifier: 'md.tolaria.mobile.ota-validation' }
  if (profile !== 'testflight' && profile !== 'production') {
    throw new Error('TOLARIA_BUILD_PROFILE must be development, testflight, production or ota-validation')
  }
  return {
    ...ios,
    bundleIdentifier: 'md.tolaria.mobile',
    appleTeamId: 'D84V3C272P',
    buildNumber: testFlightBuildNumber(),
  }
}

function androidBuildConfiguration(android) {
  if (process.env.TOLARIA_BUILD_PROFILE !== 'ota-validation') return android
  return { ...android, package: 'md.tolaria.mobile.ota_validation' }
}

function testFlightBuildNumber() {
  const number = process.env.TOLARIA_IOS_BUILD_NUMBER || ''
  if (!/^[1-9][0-9]{0,3}$/.test(number)) {
    throw new Error('TOLARIA_IOS_BUILD_NUMBER must be an integer from 1 to 9999')
  }
  return number
}
