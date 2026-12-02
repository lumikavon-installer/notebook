import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Settings } from '../types'
import { SettingsPanel } from './SettingsPanel'
import { SETTINGS_SECTION_IDS } from './settingsSectionIds'

const settings = {
  auto_pull_interval_minutes: null, git_enabled: null, git_path: null, git_provider: null,
  git_wsl_distro: null, autogit_enabled: null, autogit_use_ai_commit_messages: null,
  autogit_idle_threshold_seconds: null, autogit_inactive_threshold_seconds: null,
  auto_advance_inbox_after_organize: null, telemetry_consent: null, crash_reporting_enabled: null,
  analytics_enabled: null, anonymous_id: null, release_channel: null, automatic_update_checks_enabled: null,
  theme_mode: null, ui_language: null, date_display_format: null, default_ai_agent: null,
  hide_gitignored_files: null, all_notes_show_pdfs: null, all_notes_show_images: null,
  all_notes_show_unsupported: null,
} satisfies Settings

describe('SettingsPanel tabs', () => {
  it('opens the requested section and exposes horizontal tab and panel relationships', () => {
    render(<SettingsPanel open settings={settings} initialSectionId={SETTINGS_SECTION_IDS.appearance} onSave={vi.fn()} onClose={vi.fn()} />)
    const list = screen.getByRole('tablist', { name: 'Settings' })
    expect(list).toHaveAttribute('aria-orientation', 'horizontal')
    const tab = within(list).getByRole('tab', { name: 'Appearance' })
    const panel = screen.getByRole('tabpanel', { name: 'Appearance' })
    expect(tab).toHaveAttribute('aria-selected', 'true')
    expect(tab).toHaveAttribute('aria-controls', panel.id)
    expect(panel).toContainElement(screen.getByTestId('settings-ui-language'))
    expect(screen.getByTestId('settings-pull-interval')).not.toBeVisible()
  })

  it('follows a changed initial section and falls back when Git is unavailable', () => {
    const capabilities = { git: false, mcp: true, updater: true, multiWindow: true, openCode: true, cliAgents: true }
    const view = render(<SettingsPanel open settings={settings} initialSectionId={SETTINGS_SECTION_IDS.ai} platformCapabilities={capabilities} onSave={vi.fn()} onClose={vi.fn()} />)
    expect(screen.getByRole('tab', { name: 'AI Agents' })).toHaveAttribute('aria-selected', 'true')
    view.rerender(<SettingsPanel open settings={settings} initialSectionId={SETTINGS_SECTION_IDS.autogit} platformCapabilities={capabilities} onSave={vi.fn()} onClose={vi.fn()} />)
    expect(screen.getByRole('tab', { name: 'Sync & Updates' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.queryByRole('tab', { name: 'Git' })).not.toBeInTheDocument()
  })

  it('retains both settings and unfinished provider drafts across tab switches', () => {
    const save = vi.fn()
    render(<SettingsPanel open settings={settings} onSave={save} onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('switch', { name: 'Check for updates automatically' }))
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'AI Agents' }), { button: 0 })
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Local model' }), { button: 0 })
    fireEvent.change(screen.getByLabelText('Model ID'), { target: { value: 'unfinished-model' } })
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Sync & Updates' }), { button: 0 })
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'AI Agents' }), { button: 0 })
    expect(screen.getByLabelText('Model ID')).toHaveValue('unfinished-model')
    fireEvent.click(screen.getByTestId('settings-save'))
    expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ automatic_update_checks_enabled: false }))
  })

  it('uses arrow keys to select tabs and excludes inactive panels from focus', async () => {
    render(<SettingsPanel open settings={settings} onSave={vi.fn()} onClose={vi.fn()} />)
    const sync = screen.getByRole('tab', { name: 'Sync & Updates' })
    act(() => sync.focus())
    fireEvent.keyDown(sync, { key: 'ArrowRight' })
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Vaults' })).toHaveAttribute('aria-selected', 'true'))
    expect(screen.getAllByRole('tabpanel')).toHaveLength(1)
  })
})
