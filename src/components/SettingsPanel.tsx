import { AiAgentSettingsSection } from './AiAgentSettingsSection'
import { AppearanceSettingsSection } from './SettingsAppearanceSections'
import { Cube, X } from '@phosphor-icons/react'
import {
  createMissingAiAgentsStatus,
  resolveDefaultAiAgent,
  type AiAgentId,
  type AiAgentsStatus,
} from '../lib/aiAgents'
import {
  normalizeAiModelProviders,
  resolveAiTarget,
  type AiModelProvider,
} from '../lib/aiTargets'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { GitProviderId, Settings } from '../types'
import {
  SYSTEM_UI_LANGUAGE,
  createTranslator,
  localeDisplayName,
  resolveEffectiveLocale,
  serializeUiLanguagePreference,
  type AppLocale,
  type UiLanguagePreference,
} from '../lib/i18n'
import {
  applyThemeSelectionToDocument,
  DEFAULT_THEME_MODE,
  readStoredThemeMode,
  type ThemeMode,
  writeStoredThemeMode,
} from '../lib/themeMode'
import { trackEvent } from '../lib/telemetry'
import { shouldHideGitignoredFiles } from '../lib/gitignoredVisibility'
import { areGitFeaturesEnabled } from '../lib/gitSettings'
import { areAiFeaturesEnabled } from '../lib/aiFeatures'
import { areAutomaticUpdateChecksEnabled } from '../lib/automaticUpdateChecks'
import { trackAllNotesVisibilityChanged } from '../lib/productAnalytics'
import { GitSettingsSection } from './GitSettingsSection'
import { PrivacySettingsSection } from './PrivacySettingsSection'
import { PreferenceSyncSection } from './PreferenceSyncSection'
import { SettingsBodyNav } from './SettingsBodyNav'
import {
  SectionHeading,
  SelectControl,
  SettingsGroup,
  SettingsRow,
  SettingsSection,
  SettingsSwitchRow,
} from './SettingsControls'
import { SettingsFooter } from './SettingsFooter'
import { VaultContentSettingsSection } from './VaultContentSettingsSection'
import { WorkspaceSettingsSection } from './WorkspaceSettingsSection'
import type { PlatformCapabilities } from '../lib/platformCapabilities'
import {
  resolveAllNotesFileVisibility,
  settingsWithAllNotesFileVisibility,
  type AllNotesFileVisibility,
} from '../utils/allNotesFileVisibility'
import { DEFAULT_NOTE_WIDTH_MODE, normalizeNoteWidthMode } from '../utils/noteWidth'
import { DEFAULT_DATE_DISPLAY_FORMAT, normalizeDateDisplayFormat, type DateDisplayFormat } from '../utils/dateDisplay'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Tabs, TabsContent } from './ui/tabs'
import type { NoteWidthMode } from '../types'
import type { VaultOption } from './status-bar/types'
import { SETTINGS_SECTION_IDS } from './settingsSectionIds'
import { trackSettingsPreferenceChanges, trackTelemetryConsentChange } from './settingsPreferenceTracking'
import { useSettingsPanelAutofocus, useSettingsPanelFocusTrap } from './useSettingsPanelFocus'
import { registerMacosDismissableEscapeSurface } from '../utils/macosDismissableEscapeSurface'

interface SettingsPanelProps {
  open: boolean
  settings: Settings
  aiAgentsStatus?: AiAgentsStatus
  initialSectionId?: string | null
  locale?: AppLocale
  systemLocale?: AppLocale
  onSave: (settings: Settings) => void | Promise<boolean | void>
  onCopyMcpConfig?: () => void
  vaults?: VaultOption[]
  defaultWorkspacePath?: string | null
  onRemoveVault?: (path: string) => void
  onReorderVaults?: (orderedPaths: string[]) => void
  onSetDefaultWorkspace?: (path: string) => void
  onUpdateWorkspaceIdentity?: (path: string, patch: Partial<VaultOption>) => void
  isGitVault?: boolean
  vaultPath?: string
  explicitOrganizationEnabled?: boolean
  onSaveExplicitOrganization?: (enabled: boolean) => void
  platformCapabilities?: PlatformCapabilities
  onClose: () => void
}

interface SettingsDraft {
  pullInterval: number
  gitFeaturesEnabled: boolean
  gitProvider: GitProviderId
  gitWslDistro: string | null
  autoGitEnabled: boolean
  autoGitAiCommitMessagesEnabled: boolean
  autoGitIdleThresholdSeconds: number
  autoGitInactiveThresholdSeconds: number
  autoAdvanceInboxAfterOrganize: boolean
  aiFeaturesEnabled: boolean
  defaultAiAgent: AiAgentId
  defaultAiTarget: string
  aiModelProviders: AiModelProvider[]
  automaticUpdateChecksEnabled: boolean
  launchAtLogin: boolean
  startSilently: boolean
  windowShortcut: string
  themeMode: ThemeMode
  uiLanguage: UiLanguagePreference
  dateDisplayFormat: DateDisplayFormat
  defaultNoteWidth: NoteWidthMode
  sidebarTypePluralizationEnabled: boolean
  initialH1AutoRename: boolean
  hideGitignoredFiles: boolean
  allNotesFileVisibility: AllNotesFileVisibility
  multiWorkspaceEnabled: boolean
  crashReporting: boolean
  analytics: boolean
  explicitOrganization: boolean
}

interface SettingsBodyProps {
  t: Translate
  initialSectionId: string | null
  pullInterval: number
  setPullInterval: (value: number) => void
  gitFeaturesEnabled: boolean
  setGitFeaturesEnabled: (value: boolean) => void
  gitProvider: GitProviderId
  setGitProvider: (value: GitProviderId) => void
  gitWslDistro: string | null
  setGitWslDistro: (value: string | null) => void
  isGitVault: boolean
  vaultPath: string
  autoGitEnabled: boolean
  setAutoGitEnabled: (value: boolean) => void
  autoGitAiCommitMessagesEnabled: boolean
  setAutoGitAiCommitMessagesEnabled: (value: boolean) => void
  autoGitIdleThresholdSeconds: number
  setAutoGitIdleThresholdSeconds: (value: number) => void
  autoGitInactiveThresholdSeconds: number
  setAutoGitInactiveThresholdSeconds: (value: number) => void
  autoAdvanceInboxAfterOrganize: boolean
  setAutoAdvanceInboxAfterOrganize: (value: boolean) => void
  aiFeaturesEnabled: boolean
  setAiFeaturesEnabled: (value: boolean) => void
  aiAgentsStatus: AiAgentsStatus
  defaultAiAgent: AiAgentId
  setDefaultAiAgent: (value: AiAgentId) => void
  defaultAiTarget: string
  setDefaultAiTarget: (value: string) => void
  aiModelProviders: AiModelProvider[]
  setAiModelProviders: (value: AiModelProvider[]) => void
  onCopyMcpConfig?: () => void
  automaticUpdateChecksEnabled: boolean
  setAutomaticUpdateChecksEnabled: (value: boolean) => void
  launchAtLogin: boolean
  setLaunchAtLogin: (value: boolean) => void
  startSilently: boolean
  setStartSilently: (value: boolean) => void
  windowShortcut: string
  setWindowShortcut: (value: string) => void
  themeMode: ThemeMode
  setThemeMode: (value: ThemeMode) => void
  uiLanguage: UiLanguagePreference
  setUiLanguage: (value: UiLanguagePreference) => void
  dateDisplayFormat: DateDisplayFormat
  setDateDisplayFormat: (value: DateDisplayFormat) => void
  defaultNoteWidth: NoteWidthMode
  setDefaultNoteWidth: (value: NoteWidthMode) => void
  sidebarTypePluralizationEnabled: boolean
  setSidebarTypePluralizationEnabled: (value: boolean) => void
  locale: AppLocale
  systemLocale: AppLocale
  initialH1AutoRename: boolean
  setInitialH1AutoRename: (value: boolean) => void
  hideGitignoredFiles: boolean
  setHideGitignoredFiles: (value: boolean) => void
  allNotesFileVisibility: AllNotesFileVisibility
  setAllNotesFileVisibility: (value: AllNotesFileVisibility) => void
  multiWorkspaceEnabled: boolean
  setMultiWorkspaceEnabled: (value: boolean) => void
  vaults: VaultOption[]
  defaultWorkspacePath?: string | null
  onRemoveVault?: (path: string) => void
  onReorderVaults?: (orderedPaths: string[]) => void
  onSetDefaultWorkspace?: (path: string) => void
  onUpdateWorkspaceIdentity?: (path: string, patch: Partial<VaultOption>) => void
  explicitOrganization: boolean
  setExplicitOrganization: (value: boolean) => void
  crashReporting: boolean
  setCrashReporting: (value: boolean) => void
  analytics: boolean
  setAnalytics: (value: boolean) => void
  platformCapabilities?: PlatformCapabilities
}

const PULL_INTERVAL_OPTIONS = [1, 2, 5, 10, 15, 30] as const
const DEFAULT_AUTOGIT_IDLE_THRESHOLD_SECONDS = 90
const DEFAULT_AUTOGIT_INACTIVE_THRESHOLD_SECONDS = 30
type Translate = ReturnType<typeof createTranslator>

function isSaveShortcut(event: { ctrlKey: boolean; key: string; metaKey: boolean }): boolean {
  return event.key === 'Enter' && (event.metaKey || event.ctrlKey)
}

function createSettingsDraft(settings: Settings, explicitOrganizationEnabled: boolean): SettingsDraft {
  return {
    pullInterval: settings.auto_pull_interval_minutes ?? 5,
    gitFeaturesEnabled: areGitFeaturesEnabled(settings),
    gitProvider: normalizeSettingsGitProvider(settings.git_provider),
    gitWslDistro: settings.git_wsl_distro?.trim() || null,
    autoGitEnabled: settings.autogit_enabled ?? false,
    autoGitAiCommitMessagesEnabled: settings.autogit_use_ai_commit_messages ?? false,
    autoGitIdleThresholdSeconds: sanitizePositiveInteger(
      settings.autogit_idle_threshold_seconds,
      DEFAULT_AUTOGIT_IDLE_THRESHOLD_SECONDS,
    ),
    autoGitInactiveThresholdSeconds: sanitizePositiveInteger(
      settings.autogit_inactive_threshold_seconds,
      DEFAULT_AUTOGIT_INACTIVE_THRESHOLD_SECONDS,
    ),
    autoAdvanceInboxAfterOrganize: settings.auto_advance_inbox_after_organize ?? false,
    aiFeaturesEnabled: areAiFeaturesEnabled(settings),
    defaultAiAgent: resolveDefaultAiAgent(settings.default_ai_agent),
    defaultAiTarget: resolveAiTarget(settings).id,
    aiModelProviders: normalizeAiModelProviders(settings.ai_model_providers),
    automaticUpdateChecksEnabled: areAutomaticUpdateChecksEnabled(settings),
    launchAtLogin: settings.launch_at_login === true,
    startSilently: settings.start_silently === true,
    windowShortcut: settings.window_shortcut ?? 'Alt+N',
    themeMode: resolveSettingsDraftThemeMode(settings.theme_mode),
    uiLanguage: settings.ui_language ?? SYSTEM_UI_LANGUAGE,
    dateDisplayFormat: normalizeDateDisplayFormat(settings.date_display_format) ?? DEFAULT_DATE_DISPLAY_FORMAT,
    defaultNoteWidth: normalizeNoteWidthMode(settings.note_width_mode) ?? DEFAULT_NOTE_WIDTH_MODE,
    sidebarTypePluralizationEnabled: settings.sidebar_type_pluralization_enabled ?? true,
    initialH1AutoRename: settings.initial_h1_auto_rename_enabled ?? true,
    hideGitignoredFiles: shouldHideGitignoredFiles(settings),
    allNotesFileVisibility: resolveAllNotesFileVisibility(settings),
    multiWorkspaceEnabled: settings.multi_workspace_enabled === true,
    crashReporting: settings.crash_reporting_enabled ?? false,
    analytics: settings.analytics_enabled ?? false,
    explicitOrganization: explicitOrganizationEnabled,
  }
}

function resolveSettingsDraftThemeMode(themeMode: Settings['theme_mode']): ThemeMode {
  if (themeMode) return themeMode
  if (typeof window === 'undefined') return DEFAULT_THEME_MODE
  return readStoredThemeMode(window.localStorage) ?? DEFAULT_THEME_MODE
}

function resolveTelemetryConsent(settings: Settings, draft: SettingsDraft): boolean | null {
  if (draft.crashReporting || draft.analytics) return true
  return settings.telemetry_consent === null ? null : false
}

function resolveAnonymousId(settings: Settings, draft: SettingsDraft): string | null {
  if (draft.crashReporting || draft.analytics) {
    return settings.anonymous_id ?? crypto.randomUUID()
  }

  return settings.anonymous_id
}

function buildSettingsFromDraft(settings: Settings, draft: SettingsDraft): Settings {
  const nextSettings = {
    ...settings,
    auto_pull_interval_minutes: draft.pullInterval,
    git_enabled: draft.gitFeaturesEnabled,
    git_provider: draft.gitProvider === 'native' ? null : draft.gitProvider,
    git_wsl_distro: draft.gitProvider === 'wsl' ? draft.gitWslDistro : null,
    autogit_enabled: draft.autoGitEnabled,
    autogit_use_ai_commit_messages: draft.autoGitAiCommitMessagesEnabled,
    autogit_idle_threshold_seconds: draft.autoGitIdleThresholdSeconds,
    autogit_inactive_threshold_seconds: draft.autoGitInactiveThresholdSeconds,
    auto_advance_inbox_after_organize: draft.autoAdvanceInboxAfterOrganize,
    telemetry_consent: resolveTelemetryConsent(settings, draft),
    crash_reporting_enabled: draft.crashReporting,
    analytics_enabled: draft.analytics,
    anonymous_id: resolveAnonymousId(settings, draft),
    release_channel: null,
    automatic_update_checks_enabled: draft.automaticUpdateChecksEnabled ? null : false,
    launch_at_login: draft.launchAtLogin,
    start_silently: draft.startSilently,
    window_shortcut: draft.windowShortcut,
    theme_mode: draft.themeMode,
    ui_language: serializeUiLanguagePreference(draft.uiLanguage),
    date_display_format: draft.dateDisplayFormat,
    note_width_mode: draft.defaultNoteWidth,
    sidebar_type_pluralization_enabled: draft.sidebarTypePluralizationEnabled,
    initial_h1_auto_rename_enabled: draft.initialH1AutoRename,
    ai_features_enabled: draft.aiFeaturesEnabled,
    default_ai_agent: draft.defaultAiAgent,
    default_ai_target: draft.defaultAiTarget,
    ai_model_providers: draft.aiModelProviders.length > 0 ? draft.aiModelProviders : null,
    hide_gitignored_files: draft.hideGitignoredFiles,
    multi_workspace_enabled: draft.multiWorkspaceEnabled,
  }
  return settingsWithAllNotesFileVisibility(nextSettings, draft.allNotesFileVisibility)
}

function normalizeSettingsGitProvider(value: Settings['git_provider']): GitProviderId {
  return value === 'wsl' ? 'wsl' : 'native'
}

function sanitizePositiveInteger(value: number | null | undefined, fallback: number): number {
  if (value === null || value === undefined || !Number.isFinite(value) || value < 1) return fallback
  return Math.round(value)
}

function applyThemeModeSelection(value: ThemeMode): void {
  const matchMedia = typeof window !== 'undefined' ? window.matchMedia?.bind(window) : undefined
  if (typeof document !== 'undefined') applyThemeSelectionToDocument(document, value, matchMedia)
  if (typeof window !== 'undefined') writeStoredThemeMode(window.localStorage, value)
}

export function SettingsPanel(options: SettingsPanelProps) {
  const { open, settings, aiAgentsStatus = createMissingAiAgentsStatus(), initialSectionId = null, locale = 'en', systemLocale = locale, onSave, onCopyMcpConfig, vaults = [], defaultWorkspacePath = null, onRemoveVault, onReorderVaults, onSetDefaultWorkspace, onUpdateWorkspaceIdentity, isGitVault = true, vaultPath = '', explicitOrganizationEnabled = true, onSaveExplicitOrganization, platformCapabilities, onClose } = options
  const initialDraft = useMemo(
    () => createSettingsDraft(settings, explicitOrganizationEnabled),
    [explicitOrganizationEnabled, settings],
  )
  if (!open) return null

  return (
    <SettingsPanelInner
      settings={settings}
      aiAgentsStatus={aiAgentsStatus}
      initialDraft={initialDraft}
      initialSectionId={initialSectionId}
      locale={locale}
      systemLocale={systemLocale}
      onSave={onSave}
      onCopyMcpConfig={onCopyMcpConfig}
      vaults={vaults}
      defaultWorkspacePath={defaultWorkspacePath}
      {...{
        onRemoveVault,
        onReorderVaults,
        onSetDefaultWorkspace,
        onUpdateWorkspaceIdentity,
      }}
      isGitVault={isGitVault}
      vaultPath={vaultPath}
      explicitOrganizationEnabled={explicitOrganizationEnabled}
      onSaveExplicitOrganization={onSaveExplicitOrganization}
      platformCapabilities={platformCapabilities}
      onClose={onClose}
    />
  )
}

type SettingsPanelInnerProps = Omit<
  SettingsPanelProps,
  'open' | 'explicitOrganizationEnabled' | 'aiAgentsStatus' | 'isGitVault' | 'vaultPath' | 'platformCapabilities'
> & {
  aiAgentsStatus: AiAgentsStatus
  initialDraft: SettingsDraft
  initialSectionId: string | null
  locale: AppLocale
  systemLocale: AppLocale
  isGitVault: boolean
  vaultPath: string
  explicitOrganizationEnabled: boolean
  platformCapabilities?: PlatformCapabilities
}

function useSettingsDraftActions(options: Pick<SettingsPanelInnerProps, 'initialDraft' | 'onClose' | 'onSave' | 'onSaveExplicitOrganization' | 'settings'>) {
  const { initialDraft, onClose, onSave, onSaveExplicitOrganization, settings } = options
  const [draft, setDraft] = useState(initialDraft)
  const [draftSource, setDraftSource] = useState(initialDraft)
  const [draftBase, setDraftBase] = useState(settings)
  const [saveFailed, setSaveFailed] = useState(false)
  const [pendingImmediate, setPendingImmediate] = useState<{ draft: SettingsDraft; baseline: Settings["settings_revision"] } | null>(null)
  if (draftSource !== initialDraft) {
    setDraftSource(initialDraft)
    if (pendingImmediate && pendingImmediate.baseline === draftBase.settings_revision && JSON.stringify(pendingImmediate.draft) === JSON.stringify(initialDraft)) {
      setDraftBase(settings)
    } else if (JSON.stringify(draft) === JSON.stringify(draftSource)) {
      setDraft(initialDraft)
      setDraftBase(settings)
    }
    setPendingImmediate(null)
  }
  const updateDraft = useCallback(<Key extends keyof SettingsDraft>(key: Key, value: SettingsDraft[Key]) => {
    setDraft((current) => ({ ...current, [key]: value }))
  }, [])
  const saveImmediate = useCallback((value: Settings) => {
    const outcome = onSave(value)
    if (outcome instanceof Promise) void outcome.then((saved) => { if (saved === false) setSaveFailed(true) }).catch(() => setSaveFailed(true))
  }, [onSave])
  const handleGitignoredVisibilityChange = useCallback((value: boolean) => {
    setPendingImmediate({ draft: { ...draftSource, hideGitignoredFiles: value }, baseline: settings.settings_revision })
    updateDraft('hideGitignoredFiles', value)
    saveImmediate({ ...settings, hide_gitignored_files: value })
  }, [draftSource, saveImmediate, settings, updateDraft])
  const handleAllNotesFileVisibilityChange = useCallback((value: AllNotesFileVisibility) => {
    setPendingImmediate({ draft: { ...draftSource, allNotesFileVisibility: value }, baseline: settings.settings_revision })
    trackAllNotesVisibilityChanged(draft.allNotesFileVisibility, value)
    updateDraft('allNotesFileVisibility', value)
    saveImmediate(settingsWithAllNotesFileVisibility(settings, value))
  }, [draft.allNotesFileVisibility, draftSource, saveImmediate, settings, updateDraft])
  const handleThemeModeChange = useCallback((value: ThemeMode) => {
    setPendingImmediate({ draft: { ...draftSource, themeMode: value }, baseline: settings.settings_revision })
    updateDraft('themeMode', value)
    applyThemeModeSelection(value)
    saveImmediate({ ...settings, theme_mode: value })
  }, [draftSource, saveImmediate, settings, updateDraft])
  const handleUiLanguageChange = useCallback((value: UiLanguagePreference) => {
    setPendingImmediate({ draft: { ...draftSource, uiLanguage: value }, baseline: settings.settings_revision })
    updateDraft('uiLanguage', value)
    saveImmediate({ ...settings, ui_language: serializeUiLanguagePreference(value), release_channel: null })
    trackEvent('ui_language_changed', { language: value })
  }, [draftSource, saveImmediate, settings, updateDraft])
  const handleSave = useCallback(() => {
    trackTelemetryConsentChange(settings.analytics_enabled === true, draft.analytics)
    trackSettingsPreferenceChanges(settings, draft)
    const finish = (succeeded: boolean | void) => {
      if (succeeded === false) { setSaveFailed(true); return }
      if (draft.windowShortcut !== (draftBase.window_shortcut ?? 'Alt+N')) trackEvent('window_shortcut_changed')
      onSaveExplicitOrganization?.(draft.explicitOrganization)
      onClose()
    }
    const outcome = onSave(buildSettingsFromDraft(draftBase, draft))
    if (outcome instanceof Promise) void outcome.then(finish).catch(() => setSaveFailed(true))
    else finish(outcome)
  }, [draft, draftBase, onClose, onSave, onSaveExplicitOrganization, settings])
  return { draft, saveFailed, updateDraft, handleGitignoredVisibilityChange, handleAllNotesFileVisibilityChange, handleThemeModeChange, handleUiLanguageChange, handleSave }
}

function useSettingsPanelInteractions(options: {
  backdropRef: React.RefObject<HTMLDivElement | null>
  handleSave: () => void
  onClose: () => void
  panelRef: React.RefObject<HTMLDivElement | null>
}): void {
  const { backdropRef, handleSave, onClose, panelRef } = options
  useEffect(registerMacosDismissableEscapeSurface, [])
  useSettingsPanelAutofocus(panelRef)
  useSettingsPanelFocusTrap(panelRef)
  useEffect(() => {
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onClose()
      } else if (isSaveShortcut(event)) {
        event.preventDefault()
        handleSave()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handleSave, onClose])
  useEffect(() => {
    const backdrop = backdropRef.current
    if (!backdrop) return
    const handleBackdropClick = (event: MouseEvent) => {
      if (event.target === backdrop) onClose()
    }
    backdrop.addEventListener('click', handleBackdropClick)
    return () => backdrop.removeEventListener('click', handleBackdropClick)
  }, [backdropRef, onClose])
}

function SettingsPanelInner(options: SettingsPanelInnerProps) {
  const { settings, aiAgentsStatus, initialDraft, initialSectionId, systemLocale, onSave, onCopyMcpConfig, vaults, defaultWorkspacePath, onRemoveVault, onReorderVaults, onSetDefaultWorkspace, onUpdateWorkspaceIdentity, isGitVault, vaultPath, onSaveExplicitOrganization, platformCapabilities, onClose } = options
  const backdropRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const { draft, saveFailed, updateDraft, handleGitignoredVisibilityChange, handleAllNotesFileVisibilityChange, handleThemeModeChange, handleUiLanguageChange, handleSave } = useSettingsDraftActions({ initialDraft, onClose, onSave, onSaveExplicitOrganization, settings })
  const draftLocale = resolveEffectiveLocale(draft.uiLanguage, [systemLocale])
  const t = createTranslator(draftLocale)
  useSettingsPanelInteractions({ backdropRef, handleSave, onClose, panelRef })

  return (
    <SettingsPanelFrame {...{ backdropRef, handleSave, onClose, panelRef, t }}>
      {saveFailed && <p role="alert" className="px-6 text-sm text-destructive">{t('settings.preferenceSync.saveFailed')}</p>}
      <SettingsBodyFromDraft
        t={t}
        initialSectionId={initialSectionId}
        draft={draft}
        locale={draftLocale}
        systemLocale={systemLocale}
        updateDraft={updateDraft}
        isGitVault={isGitVault}
        vaultPath={vaultPath}
        aiAgentsStatus={aiAgentsStatus}
        onCopyMcpConfig={onCopyMcpConfig}
        vaults={vaults ?? []}
        defaultWorkspacePath={defaultWorkspacePath}
        {...{
          onRemoveVault,
          onReorderVaults,
          onSetDefaultWorkspace,
          onUpdateWorkspaceIdentity,
        }}
        setThemeMode={handleThemeModeChange}
        setUiLanguage={handleUiLanguageChange}
        setHideGitignoredFiles={handleGitignoredVisibilityChange}
        setAllNotesFileVisibility={handleAllNotesFileVisibilityChange}
        platformCapabilities={platformCapabilities}
      />
    </SettingsPanelFrame>
  )
}

interface SettingsPanelFrameProps {
  backdropRef: React.RefObject<HTMLDivElement | null>
  children: ReactNode
  handleSave: () => void
  onClose: () => void
  panelRef: React.RefObject<HTMLDivElement | null>
  t: Translate
}

function SettingsPanelFrame({ backdropRef, children, handleSave, onClose, panelRef, t }: SettingsPanelFrameProps) {
  return (
    <div
      ref={backdropRef}
      className="fixed inset-0 z-[1300] flex items-center justify-center"
      style={{ background: 'var(--shadow-overlay)' }}
      data-testid="settings-panel"
    >
      <SettingsBackdropCloseButton onClose={onClose} t={t} />
      <div
        ref={panelRef}
        className="relative rounded-lg border border-border bg-background shadow-[0_18px_55px_var(--shadow-dialog)]"
        style={{
          width: 'min(960px, calc(100vw - 48px))',
          height: 'min(720px, 86vh)',
          maxHeight: '86vh',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <SettingsHeader onClose={onClose} t={t} />
        {children}
        <SettingsFooter onClose={onClose} onSave={handleSave} t={t} />
      </div>
    </div>
  )
}

function SettingsBackdropCloseButton({ onClose, t }: { onClose: () => void; t: Translate }) {
  return (
    <button
      type="button"
      aria-label={t('settings.close')}
      className="absolute inset-0 cursor-default border-0 bg-transparent p-0"
      onClick={onClose}
    />
  )
}

function SettingsHeader({ onClose, t }: { onClose: () => void; t: Translate }) {
  return (
    <div
      className="flex items-center justify-between shrink-0"
      style={{
        height: 56,
        padding: '0 24px',
        borderBottom: '1px solid var(--border)',
      }}
    >
      <span style={{ fontSize: 16, fontWeight: 600, color: 'var(--foreground)' }}>{t('settings.title')}</span>
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={onClose}
        title={t('settings.close')}
        aria-label={t('settings.close')}
      >
        <X size={16} />
      </Button>
    </div>
  )
}

interface SettingsBodyFromDraftProps {
  t: Translate
  initialSectionId: string | null
  draft: SettingsDraft
  locale: AppLocale
  systemLocale: AppLocale
  updateDraft: <Key extends keyof SettingsDraft>(key: Key, value: SettingsDraft[Key]) => void
  isGitVault: boolean
  vaultPath: string
  aiAgentsStatus: AiAgentsStatus
  onCopyMcpConfig?: () => void
  vaults: VaultOption[]
  defaultWorkspacePath?: string | null
  onRemoveVault?: (path: string) => void
  onReorderVaults?: (orderedPaths: string[]) => void
  onSetDefaultWorkspace?: (path: string) => void
  onUpdateWorkspaceIdentity?: (path: string, patch: Partial<VaultOption>) => void
  setThemeMode: (value: ThemeMode) => void
  setUiLanguage: (value: UiLanguagePreference) => void
  setHideGitignoredFiles: (value: boolean) => void
  setAllNotesFileVisibility: (value: AllNotesFileVisibility) => void
  platformCapabilities?: PlatformCapabilities
}

function SettingsBodyFromDraft(options: SettingsBodyFromDraftProps) {
  const { t, initialSectionId, draft, locale, systemLocale, updateDraft, isGitVault, vaultPath, aiAgentsStatus, onCopyMcpConfig, vaults, defaultWorkspacePath, onRemoveVault, onReorderVaults, onSetDefaultWorkspace, onUpdateWorkspaceIdentity, setThemeMode, setUiLanguage, setHideGitignoredFiles, setAllNotesFileVisibility, platformCapabilities } = options
  return (
    <SettingsBody
      t={t}
      initialSectionId={initialSectionId}
      locale={locale}
      systemLocale={systemLocale}
      pullInterval={draft.pullInterval}
      setPullInterval={(value) => updateDraft('pullInterval', value)}
      gitFeaturesEnabled={draft.gitFeaturesEnabled}
      setGitFeaturesEnabled={(value) => updateDraft('gitFeaturesEnabled', value)}
      gitProvider={draft.gitProvider}
      setGitProvider={(value) => updateDraft('gitProvider', value)}
      gitWslDistro={draft.gitWslDistro}
      setGitWslDistro={(value) => updateDraft('gitWslDistro', value)}
      isGitVault={isGitVault}
      vaultPath={vaultPath}
      autoGitEnabled={draft.autoGitEnabled}
      setAutoGitEnabled={(value) => updateDraft('autoGitEnabled', value)}
      autoGitAiCommitMessagesEnabled={draft.autoGitAiCommitMessagesEnabled}
      setAutoGitAiCommitMessagesEnabled={(value) => updateDraft('autoGitAiCommitMessagesEnabled', value)}
      autoGitIdleThresholdSeconds={draft.autoGitIdleThresholdSeconds}
      setAutoGitIdleThresholdSeconds={(value) => updateDraft('autoGitIdleThresholdSeconds', value)}
      autoGitInactiveThresholdSeconds={draft.autoGitInactiveThresholdSeconds}
      setAutoGitInactiveThresholdSeconds={(value) => updateDraft('autoGitInactiveThresholdSeconds', value)}
      autoAdvanceInboxAfterOrganize={draft.autoAdvanceInboxAfterOrganize}
      setAutoAdvanceInboxAfterOrganize={(value) => updateDraft('autoAdvanceInboxAfterOrganize', value)}
      aiFeaturesEnabled={draft.aiFeaturesEnabled}
      setAiFeaturesEnabled={(value) => updateDraft('aiFeaturesEnabled', value)}
      aiAgentsStatus={aiAgentsStatus}
      defaultAiAgent={draft.defaultAiAgent}
      setDefaultAiAgent={(value) => updateDraft('defaultAiAgent', value)}
      defaultAiTarget={draft.defaultAiTarget}
      setDefaultAiTarget={(value) => updateDraft('defaultAiTarget', value)}
      aiModelProviders={draft.aiModelProviders}
      setAiModelProviders={(value) => updateDraft('aiModelProviders', value)}
      onCopyMcpConfig={onCopyMcpConfig}
      automaticUpdateChecksEnabled={draft.automaticUpdateChecksEnabled}
      setAutomaticUpdateChecksEnabled={(value) => updateDraft('automaticUpdateChecksEnabled', value)}
      launchAtLogin={draft.launchAtLogin}
      setLaunchAtLogin={(value) => updateDraft('launchAtLogin', value)}
      startSilently={draft.startSilently}
      setStartSilently={(value) => updateDraft('startSilently', value)}
      windowShortcut={draft.windowShortcut}
      setWindowShortcut={(value) => updateDraft('windowShortcut', value)}
      themeMode={draft.themeMode}
      setThemeMode={setThemeMode}
      uiLanguage={draft.uiLanguage}
      setUiLanguage={setUiLanguage}
      dateDisplayFormat={draft.dateDisplayFormat}
      setDateDisplayFormat={(value) => updateDraft('dateDisplayFormat', value)}
      defaultNoteWidth={draft.defaultNoteWidth}
      setDefaultNoteWidth={(value) => updateDraft('defaultNoteWidth', value)}
      sidebarTypePluralizationEnabled={draft.sidebarTypePluralizationEnabled}
      setSidebarTypePluralizationEnabled={(value) => updateDraft('sidebarTypePluralizationEnabled', value)}
      initialH1AutoRename={draft.initialH1AutoRename}
      setInitialH1AutoRename={(value) => updateDraft('initialH1AutoRename', value)}
      hideGitignoredFiles={draft.hideGitignoredFiles}
      setHideGitignoredFiles={setHideGitignoredFiles}
      allNotesFileVisibility={draft.allNotesFileVisibility}
      setAllNotesFileVisibility={setAllNotesFileVisibility}
      multiWorkspaceEnabled={draft.multiWorkspaceEnabled}
      setMultiWorkspaceEnabled={(value) => updateDraft('multiWorkspaceEnabled', value)}
      vaults={vaults}
      defaultWorkspacePath={defaultWorkspacePath}
      {...{
        onRemoveVault,
        onReorderVaults,
        onSetDefaultWorkspace,
        onUpdateWorkspaceIdentity,
      }}
      explicitOrganization={draft.explicitOrganization}
      setExplicitOrganization={(value) => updateDraft('explicitOrganization', value)}
      crashReporting={draft.crashReporting}
      setCrashReporting={(value) => updateDraft('crashReporting', value)}
      analytics={draft.analytics}
      setAnalytics={(value) => updateDraft('analytics', value)}
      platformCapabilities={platformCapabilities}
    />
  )
}

function SettingsBody(props: SettingsBodyProps) {
  const gitAvailable = props.platformCapabilities?.git !== false
  const initialTab = Object.values(SETTINGS_SECTION_IDS).find((id) => id === props.initialSectionId && (gitAvailable || id !== SETTINGS_SECTION_IDS.autogit)) ?? SETTINGS_SECTION_IDS.sync
  const [activeTab, setActiveTab] = useState<string>(initialTab)
  const scrollRef = useRef<HTMLDivElement>(null)
  useEffect(() => { setActiveTab(initialTab) }, [initialTab])
  useEffect(() => {
    if (!gitAvailable && activeTab === SETTINGS_SECTION_IDS.autogit) setActiveTab(SETTINGS_SECTION_IDS.sync)
  }, [activeTab, gitAvailable])
  return (
    <Tabs value={activeTab} onValueChange={(value) => { setActiveTab(value); if (scrollRef.current) scrollRef.current.scrollTop = 0 }} className="min-h-0 min-w-0 flex-1 gap-0 overflow-hidden">
      <SettingsBodyNav t={props.t} gitAvailable={gitAvailable} />
      <div ref={scrollRef} className="min-w-0 flex-1 overflow-auto px-6 py-4" data-testid="settings-scroll-area">
        <SettingsSyncAndAppearanceSections {...props} activeTab={activeTab} />
        <SettingsContentSections {...props} activeTab={activeTab} />
        <SettingsAgentWorkflowSections {...props} activeTab={activeTab} />
      </div>
    </Tabs>
  )
}

function SettingsTab({ id, activeTab, children }: { id: string; activeTab: string; children: ReactNode }) {
  return <TabsContent value={id} forceMount hidden={activeTab !== id}>{children}</TabsContent>
}

function SettingsSyncAndAppearanceSections(options: SettingsBodyProps & { activeTab: string }) {
  const { t, locale, systemLocale, multiWorkspaceEnabled, setMultiWorkspaceEnabled, vaults, defaultWorkspacePath, onRemoveVault, onReorderVaults, onSetDefaultWorkspace, onUpdateWorkspaceIdentity, themeMode, setThemeMode, uiLanguage, setUiLanguage, dateDisplayFormat, setDateDisplayFormat } = options
  return (
    <>
      <SettingsTab id={SETTINGS_SECTION_IDS.sync} activeTab={options.activeTab}><SettingsSection id={SETTINGS_SECTION_IDS.sync} showDivider={false}>
        <SyncAndUpdatesSection {...options} />
        {options.platformCapabilities?.desktopShell !== false && <PreferenceSyncSection t={t} />}
      </SettingsSection></SettingsTab>
      <SettingsTab id={SETTINGS_SECTION_IDS.workspaces} activeTab={options.activeTab}><SettingsSection id={SETTINGS_SECTION_IDS.workspaces}>
        <SectionHeading icon={<Cube size={16} aria-hidden="true" />} title={t('settings.workspaces.title')} />
        <WorkspaceSettingsSection
          defaultWorkspacePath={defaultWorkspacePath}
          enabled={multiWorkspaceEnabled}
          locale={locale}
          onEnabledChange={setMultiWorkspaceEnabled}
          {...{
            onRemoveVault,
            onReorderVaults,
            onSetDefaultWorkspace,
            onUpdateWorkspaceIdentity,
          }}
          vaults={vaults}
        />
      </SettingsSection></SettingsTab>
      {options.platformCapabilities?.git !== false && (
        <SettingsTab id={SETTINGS_SECTION_IDS.autogit} activeTab={options.activeTab}><SettingsSection id={SETTINGS_SECTION_IDS.autogit}>
          <GitSettingsSection {...options} />
        </SettingsSection></SettingsTab>
      )}

      <SettingsTab id={SETTINGS_SECTION_IDS.appearance} activeTab={options.activeTab}><SettingsSection id={SETTINGS_SECTION_IDS.appearance}>
        <SectionHeading title={t('settings.appearance.title')} />
        <SettingsGroup>
          <AppearanceSettingsSection t={t} themeMode={themeMode} setThemeMode={setThemeMode} dateDisplayFormat={dateDisplayFormat} setDateDisplayFormat={setDateDisplayFormat} />
          <LanguageSettingsSection
            t={t}
            locale={locale}
            systemLocale={systemLocale}
            uiLanguage={uiLanguage}
            setUiLanguage={setUiLanguage}
          />
        </SettingsGroup>
      </SettingsSection></SettingsTab>
    </>
  )
}

function SettingsContentSections(options: SettingsBodyProps & { activeTab: string }) {
  const { t, defaultNoteWidth, setDefaultNoteWidth, sidebarTypePluralizationEnabled, setSidebarTypePluralizationEnabled, initialH1AutoRename, setInitialH1AutoRename, hideGitignoredFiles, setHideGitignoredFiles, allNotesFileVisibility, setAllNotesFileVisibility } = options
  return (
    <SettingsTab id={SETTINGS_SECTION_IDS.content} activeTab={options.activeTab}><SettingsSection id={SETTINGS_SECTION_IDS.content}>
      <VaultContentSettingsSection
        t={t}
        defaultNoteWidth={defaultNoteWidth}
        setDefaultNoteWidth={setDefaultNoteWidth}
        sidebarTypePluralizationEnabled={sidebarTypePluralizationEnabled}
        setSidebarTypePluralizationEnabled={setSidebarTypePluralizationEnabled}
        initialH1AutoRename={initialH1AutoRename}
        setInitialH1AutoRename={setInitialH1AutoRename}
        hideGitignoredFiles={hideGitignoredFiles}
        setHideGitignoredFiles={setHideGitignoredFiles}
        allNotesFileVisibility={allNotesFileVisibility}
        setAllNotesFileVisibility={setAllNotesFileVisibility}
      />
    </SettingsSection></SettingsTab>
  )
}

function SettingsAgentWorkflowSections(options: SettingsBodyProps & { activeTab: string }) {
  const { t, autoAdvanceInboxAfterOrganize, setAutoAdvanceInboxAfterOrganize, aiFeaturesEnabled, setAiFeaturesEnabled, aiAgentsStatus, defaultAiAgent, setDefaultAiAgent, defaultAiTarget, setDefaultAiTarget, aiModelProviders, setAiModelProviders, onCopyMcpConfig, explicitOrganization, setExplicitOrganization, crashReporting, setCrashReporting, analytics, setAnalytics } = options
  return (
    <>
      <SettingsTab id={SETTINGS_SECTION_IDS.ai} activeTab={options.activeTab}><SettingsSection id={SETTINGS_SECTION_IDS.ai}>
        <AiAgentSettingsSection
          t={t}
          aiFeaturesEnabled={aiFeaturesEnabled}
          setAiFeaturesEnabled={setAiFeaturesEnabled}
          aiAgentsStatus={aiAgentsStatus}
          defaultAiAgent={defaultAiAgent}
          setDefaultAiAgent={setDefaultAiAgent}
          defaultAiTarget={defaultAiTarget}
          setDefaultAiTarget={setDefaultAiTarget}
          aiModelProviders={aiModelProviders}
          setAiModelProviders={setAiModelProviders}
          onCopyMcpConfig={onCopyMcpConfig}
          platformCapabilities={options.platformCapabilities}
        />
      </SettingsSection></SettingsTab>

      <SettingsTab id={SETTINGS_SECTION_IDS.workflow} activeTab={options.activeTab}><SettingsSection id={SETTINGS_SECTION_IDS.workflow}>
        <OrganizationWorkflowSection
          t={t}
          checked={explicitOrganization}
          onChange={setExplicitOrganization}
          autoAdvanceInboxAfterOrganize={autoAdvanceInboxAfterOrganize}
          onChangeAutoAdvanceInboxAfterOrganize={setAutoAdvanceInboxAfterOrganize}
        />
      </SettingsSection></SettingsTab>

      <SettingsTab id={SETTINGS_SECTION_IDS.privacy} activeTab={options.activeTab}><SettingsSection id={SETTINGS_SECTION_IDS.privacy}>
        <PrivacySettingsSection
          t={t}
          crashReporting={crashReporting}
          setCrashReporting={setCrashReporting}
          analytics={analytics}
          setAnalytics={setAnalytics}
        />
      </SettingsSection></SettingsTab>
    </>
  )
}

type SyncAndUpdatesSectionProps = Pick<
  SettingsBodyProps,
  | 't'
  | 'pullInterval'
  | 'setPullInterval'
  | 'automaticUpdateChecksEnabled'
  | 'setAutomaticUpdateChecksEnabled'
  | 'launchAtLogin'
  | 'setLaunchAtLogin'
  | 'startSilently'
  | 'setStartSilently'
  | 'windowShortcut'
  | 'setWindowShortcut'
  | 'platformCapabilities'
>

function SyncAndUpdatesSection({ t, pullInterval, setPullInterval, automaticUpdateChecksEnabled, setAutomaticUpdateChecksEnabled, launchAtLogin, setLaunchAtLogin, startSilently, setStartSilently, windowShortcut, setWindowShortcut, platformCapabilities }: SyncAndUpdatesSectionProps) {
  return (
    <>
      <SectionHeading title={t('settings.sync.title')} />

      <SettingsGroup>
        <SettingsRow label={t('settings.pullInterval')} description={t('settings.pullIntervalDescription')}>
          <SelectControl
            ariaLabel={t('settings.pullInterval')}
            value={`${pullInterval}`}
            onValueChange={(value) => setPullInterval(Number(value))}
            options={PULL_INTERVAL_OPTIONS.map((value) => ({
              value: `${value}`,
              label: `${value}`,
            }))}
            testId="settings-pull-interval"
            autoFocus={true}
          />
        </SettingsRow>

        {platformCapabilities?.updater !== false && (
          <SettingsSwitchRow
            label={t('settings.automaticUpdateChecks')}
            description={t('settings.automaticUpdateChecksDescription')}
            checked={automaticUpdateChecksEnabled}
            onChange={setAutomaticUpdateChecksEnabled}
            testId="settings-automatic-update-checks"
          />
        )}

        {platformCapabilities?.desktopShell !== false && (
          <>
            <SettingsSwitchRow
              label={t('settings.launchAtLogin')}
              description={t('settings.launchAtLoginDescription')}
              checked={launchAtLogin}
              onChange={setLaunchAtLogin}
              testId="settings-launch-at-login"
            />
            <SettingsSwitchRow
              label={t('settings.startSilently')}
              description={t('settings.startSilentlyDescription')}
              checked={startSilently}
              onChange={setStartSilently}
              testId="settings-start-silently"
            />
            <SettingsRow label={t('settings.windowShortcut')} description={t('settings.windowShortcutDescription')}>
              <Input aria-label={t('settings.windowShortcut')} value={windowShortcut} onChange={(event) => setWindowShortcut(event.target.value)} maxLength={64} />
            </SettingsRow>
          </>
        )}
      </SettingsGroup>
    </>
  )
}

function buildLanguageOptions(t: Translate, locale: AppLocale, systemLocale: AppLocale) {
  return [
    {
      value: SYSTEM_UI_LANGUAGE,
      label: t('settings.language.system', {
        language: localeDisplayName(systemLocale, locale),
      }),
    },
    { value: 'zh-CN', label: t('settings.language.chinese') },
    { value: 'en', label: t('settings.language.english') },
  ]
}

function LanguageSettingsSection({
  t,
  locale,
  systemLocale,
  uiLanguage,
  setUiLanguage,
}: Pick<SettingsBodyProps, 't' | 'locale' | 'systemLocale' | 'uiLanguage' | 'setUiLanguage'>) {
  return (
    <SettingsRow
      label={t('settings.language.title')}
      description={`${t('settings.language.description')} ${t('settings.language.summary')}`}
    >
      <SelectControl
        ariaLabel={t('settings.language.label')}
        value={uiLanguage}
        onValueChange={(value) => setUiLanguage(value as UiLanguagePreference)}
        options={buildLanguageOptions(t, locale, systemLocale)}
        testId="settings-ui-language"
      />
    </SettingsRow>
  )
}

function OrganizationWorkflowSection({
  t,
  checked,
  onChange,
  autoAdvanceInboxAfterOrganize,
  onChangeAutoAdvanceInboxAfterOrganize,
}: {
  t: Translate
  checked: boolean
  onChange: (value: boolean) => void
  autoAdvanceInboxAfterOrganize: boolean
  onChangeAutoAdvanceInboxAfterOrganize: (value: boolean) => void
}) {
  return (
    <>
      <SectionHeading title={t('settings.workflow.title')} />

      <SettingsGroup>
        <SettingsSwitchRow
          label={t('settings.workflow.explicit')}
          description={t('settings.workflow.explicitDescription')}
          checked={checked}
          onChange={onChange}
          testId="settings-explicit-organization"
        />

        <SettingsSwitchRow
          label={t('settings.workflow.autoAdvance')}
          description={t('settings.workflow.autoAdvanceDescription')}
          checked={autoAdvanceInboxAfterOrganize}
          onChange={onChangeAutoAdvanceInboxAfterOrganize}
          testId="settings-auto-advance-inbox-after-organize"
        />
      </SettingsGroup>
    </>
  )
}
