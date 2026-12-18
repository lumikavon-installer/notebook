import type { ComponentProps } from 'react'
import { DesktopAddRemoteDialog } from './DesktopAddRemoteDialog'
import { GitSetupDialog } from './GitRequiredModal'
import { RenameDetectedBanner } from './RenameDetectedBanner'
import { StatusBar } from './StatusBar'

type StatusBarProps = ComponentProps<typeof StatusBar>

interface AppWorkspaceStatusProps {
  desktopSidebar: boolean
  primaryDesktopWindow: boolean
  statusBar: StatusBarProps
  vaultReloading: boolean
  vaultContentLoading: boolean
  settingsLoaded: boolean
  rename: ComponentProps<typeof RenameDetectedBanner>
  gitFeaturesEnabled: boolean
  addRemote: ComponentProps<typeof DesktopAddRemoteDialog>
  gitSetup: ComponentProps<typeof GitSetupDialog>
}

function WorkspaceStatusBar({ desktopSidebar, settingsLoaded, statusBar, vaultReloading, vaultContentLoading }: Pick<
  AppWorkspaceStatusProps, 'desktopSidebar' | 'settingsLoaded' | 'statusBar' | 'vaultReloading' | 'vaultContentLoading'
>) {
  if (desktopSidebar) return null
  return (
    <StatusBar
      {...statusBar}
      isVaultReloading={vaultReloading || vaultContentLoading}
      onToggleThemeMode={settingsLoaded ? statusBar.onToggleThemeMode : undefined}
    />
  )
}

function WorkspaceGitDialogs({ primaryDesktopWindow, gitFeaturesEnabled, addRemote, gitSetup }: Pick<
  AppWorkspaceStatusProps, 'primaryDesktopWindow' | 'gitFeaturesEnabled' | 'addRemote' | 'gitSetup'
>) {
  return (
    <>
      {primaryDesktopWindow && (
        <DesktopAddRemoteDialog
          {...addRemote}
          key={addRemote.vaultPath}
          isGitVault={gitFeaturesEnabled && addRemote.isGitVault}
        />
      )}
      <GitSetupDialog {...gitSetup} open={gitFeaturesEnabled && gitSetup.open} />
    </>
  )
}

export function AppWorkspaceStatus(props: AppWorkspaceStatusProps) {
  return (
    <>
      <RenameDetectedBanner {...props.rename} />
      <WorkspaceStatusBar
        desktopSidebar={props.desktopSidebar}
        statusBar={props.statusBar}
        settingsLoaded={props.settingsLoaded}
        vaultReloading={props.vaultReloading}
        vaultContentLoading={props.vaultContentLoading}
      />
      <WorkspaceGitDialogs
        primaryDesktopWindow={props.primaryDesktopWindow}
        gitFeaturesEnabled={props.gitFeaturesEnabled}
        addRemote={props.addRemote}
        gitSetup={props.gitSetup}
      />
    </>
  )
}
