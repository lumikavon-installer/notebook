import './global.css'
import { useEffect } from 'react'
import { StatusBar } from 'expo-status-bar'
import * as Updates from 'expo-updates'
import { PortalHost } from '@rn-primitives/portal'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import { MobileUiLab } from './src/screens/MobileUiLab'
import { MobileThemeProvider } from './src/ui/theme/MobileThemeProvider'
import { useMobileTheme } from './src/ui/theme/useMobileTheme'
import { useNativeGitProbe } from './src/qa/nativeGitProbe'
import { logNativeMobileUpdateProof } from './src/qa/nativeMobileUpdateProbe'
import { MobileVaultProvider } from './src/workspace/MobileVaultProvider'
import { MobileSettingsProvider } from './src/settings/MobileSettingsProvider'

export function App() {
  useNativeGitProbe()
  useEffect(() => {
    logNativeMobileUpdateProof(process.env.EXPO_PUBLIC_OTA_VALIDATION_MARKER ?? 'embedded-a', Updates)
  }, [])
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <MobileSettingsProvider>
        <MobileThemeProvider><AppSurface /></MobileThemeProvider>
      </MobileSettingsProvider>
    </GestureHandlerRootView>
  )
}

function AppSurface() {
  const { colors, mode } = useMobileTheme()
  return (
      <SafeAreaProvider>
        <SafeAreaView edges={['left', 'right']} style={{ backgroundColor: colors.app, flex: 1 }}>
          <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
          <MobileVaultProvider><MobileUiLab /></MobileVaultProvider>
        </SafeAreaView>
        <PortalHost />
      </SafeAreaProvider>
  )
}
