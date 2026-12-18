import { describe, expect, test } from 'vitest'
import { render, screen } from '@testing-library/react'
import { SettingsPanel } from './SettingsPanel'
import { resolvePlatformCapabilities } from '../lib/platformCapabilities'
import { SETTINGS_SECTION_IDS } from './settingsSectionIds'

/**
 * Tests for platform capabilities in SettingsPanel (TOL-174).
 * Verifies that desktop-only settings are hidden in web builds.
 */

const mockSettings = {
  theme: 'system' as const,
  themeMode: 'light' as const,
  contentWidth: 'readable' as const,
  dateDisplayFormat: 'relative-with-dates' as const,
  sidebarTypePluralization: true,
  hideGitignoredFiles: true,
  allNotesFileVisibility: 'show' as const,
  pullInterval: 5,
  aiAgentPermissionMode: 'permissive' as const,
  aiParseLargeDocuments: false,
  aiWorkspaceConversation: 'disabled' as const,
  aiAgentFunctionMode: 'full' as const,
  aiAgentWorkflowMode: 'full' as const,
  aiContextOrchestrationMode: 'enabled' as const,
  aiAgentInvocationMode: 'commands' as const,
  aiModelTargets: {},
  aiModelProviders: [],
}

const mockAiAgentsStatus = {
  agentMode: 'missing' as const,
  agents: [],
}

describe('SettingsPanel platform capabilities', () => {
  test('shows git section when git capability is enabled', () => {
    const capabilities = resolvePlatformCapabilities('tauri')

    render(
      <SettingsPanel
        open={true}
        settings={mockSettings}
        aiAgentsStatus={mockAiAgentsStatus}
        locale="en"
        onSave={() => {}}
        onClose={() => {}}
        platformCapabilities={capabilities}
        isGitVault={true}
      />
    )

    // Git section should be in the document
    const gitSection = document.querySelector('#settings-section-autogit')
    expect(gitSection).toBeTruthy()
  })

  test('hides git section when git capability is disabled', () => {
    const capabilities = { ...resolvePlatformCapabilities('tauri'), git: false }

    render(
      <SettingsPanel
        open={true}
        settings={mockSettings}
        aiAgentsStatus={mockAiAgentsStatus}
        locale="en"
        onSave={() => {}}
        onClose={() => {}}
        platformCapabilities={capabilities}
        isGitVault={true}
      />
    )

    // Git section should not be in the document
    const gitSection = document.querySelector('#settings-section-autogit')
    expect(gitSection).toBeNull()
  })

  test('shows Copy MCP config in AI Agents when MCP is enabled', () => {
    const capabilities = resolvePlatformCapabilities('tauri')

    const mockCopyMcpConfig = () => {}

    render(
      <SettingsPanel
        open={true}
        settings={mockSettings}
        initialSectionId={SETTINGS_SECTION_IDS.ai}
        aiAgentsStatus={{
          agentMode: 'connected',
          agents: [],
        }}
        locale="en"
        onSave={() => {}}
        onClose={() => {}}
        onCopyMcpConfig={mockCopyMcpConfig}
        platformCapabilities={capabilities}
      />
    )

    expect(screen.getByRole('button', { name: 'Copy MCP config' })).toBeInTheDocument()
  })

  test('hides Copy MCP config when MCP is disabled', () => {
    const capabilities = { ...resolvePlatformCapabilities('tauri'), mcp: false }

    const mockCopyMcpConfig = () => {}

    render(
      <SettingsPanel
        open={true}
        settings={mockSettings}
        initialSectionId={SETTINGS_SECTION_IDS.ai}
        aiAgentsStatus={{
          agentMode: 'connected',
          agents: [],
        }}
        locale="en"
        onSave={() => {}}
        onClose={() => {}}
        onCopyMcpConfig={mockCopyMcpConfig}
        platformCapabilities={capabilities}
      />
    )

    expect(screen.getByText('Recognized local agents')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Copy MCP config' })).not.toBeInTheDocument()
  })

  test('handles undefined platformCapabilities gracefully', () => {
    // When platformCapabilities is undefined, all features should be shown (backwards compatibility)
    const { container } = render(
      <SettingsPanel
        open={true}
        settings={mockSettings}
        aiAgentsStatus={mockAiAgentsStatus}
        locale="en"
        onSave={() => {}}
        onClose={() => {}}
        isGitVault={true}
      />
    )

    // Git section should be in the document (defaults to showing all features)
    const gitSection = container.querySelector('#settings-section-autogit')
    expect(gitSection).toBeTruthy()

    expect(container.querySelector('[data-testid="settings-launch-at-login"]')).toBeInTheDocument()
    expect(container.querySelector('[data-testid="settings-pull-interval"]')).toBeInTheDocument()
  })

  test('web build disables all desktop-only features', () => {
    const capabilities = resolvePlatformCapabilities('remote')

    const { container } = render(
      <SettingsPanel
        open={true}
        settings={mockSettings}
        aiAgentsStatus={mockAiAgentsStatus}
        locale="en"
        onSave={() => {}}
        onClose={() => {}}
        platformCapabilities={capabilities}
        isGitVault={false}
      />
    )

    // Git section should not be in the document
    const gitSection = container.querySelector('#settings-section-autogit')
    expect(gitSection).toBeNull()

    expect(container.querySelector('[data-testid="settings-launch-at-login"]')).not.toBeInTheDocument()
    expect(container.querySelector('[data-testid="settings-pull-interval"]')).toBeInTheDocument()
  })
})
