import { fireEvent, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  AI_AGENTS_ONBOARDING_DISMISSED_STORAGE_NAME,
  createSettings,
  mockCommandResults,
  render,
} from './App.testUtils'
import App from './App'
import { AI_WORKSPACE_DOCK_REQUESTED_EVENT } from './utils/aiPromptBridge'

const SIDE_PANEL_OPEN = 'tolaria:ai-workspace-side-open'
const SIDE_PANEL_EXPANDED = 'tolaria:ai-workspace-side-expanded'
const SIDE_PANEL_WIDTH = 'tolaria:ai-workspace-side-width'

async function openSidePanel() {
  fireEvent.click(await screen.findByTestId('ai-workspace-floating-button'))
  return screen.findByTestId('ai-workspace')
}

function resizeSidePanel(fromX: number, toX: number) {
  fireEvent.mouseDown(screen.getByTestId('ai-workspace-left-resize'), { clientX: fromX })
  fireEvent.mouseMove(window, { clientX: toX })
  fireEvent.mouseUp(window)
}

describe('desktop AI side panel persistence', () => {
  beforeEach(() => {
    localStorage.setItem(AI_AGENTS_ONBOARDING_DISMISSED_STORAGE_NAME, '1')
  })

  it('restores open, expanded, width, and closed choices in successive launches', async () => {
    const firstLaunch = render(<App />)
    const firstPanel = await openSidePanel()
    resizeSidePanel(100, 40)
    expect(firstPanel).toHaveStyle({ width: '420px' })
    fireEvent.click(within(firstPanel).getByRole('button', { name: 'Expand AI workspace' }))
    firstLaunch.unmount()

    const secondLaunch = render(<App />)
    const secondPanel = await screen.findByTestId('ai-workspace')
    expect(secondPanel).toHaveAttribute('data-ai-workspace-expanded', 'true')
    fireEvent.click(within(secondPanel).getByRole('button', { name: 'Restore AI workspace panel' }))
    expect(secondPanel).toHaveStyle({ width: '420px' })
    fireEvent.click(within(screen.getByTestId('ai-workspace-side-header')).getByRole('button', { name: 'Close AI workspace' }))
    expect(screen.queryByTestId('ai-workspace')).not.toBeInTheDocument()
    secondLaunch.unmount()

    render(<App />)
    await screen.findByTestId('ai-workspace-floating-button')
    fireEvent(window, new Event(AI_WORKSPACE_DOCK_REQUESTED_EVENT))
    const thirdPanel = await screen.findByTestId('ai-workspace')
    expect(thirdPanel).toHaveAttribute('data-ai-workspace-expanded', 'false')
    expect(thirdPanel).toHaveStyle({ width: '420px' })
  })

  it('keeps a detached note window independent of the main panel choices', async () => {
    localStorage.setItem(SIDE_PANEL_OPEN, 'true')
    localStorage.setItem(SIDE_PANEL_EXPANDED, 'true')
    localStorage.setItem(SIDE_PANEL_WIDTH, '600')
    window.history.replaceState({}, '', '/?window=note&path=%2Fvault%2Fproject%2Ftest.md&vault=%2Fvault&title=Test+Project')

    const noteWindow = render(<App />)
    const panel = await openSidePanel()
    expect(panel).toHaveAttribute('data-ai-workspace-expanded', 'false')
    expect(panel).toHaveStyle({ width: '360px' })
    resizeSidePanel(100, 40)
    expect(panel).toHaveStyle({ width: '420px' })
    fireEvent.click(within(panel).getByRole('button', { name: 'Expand AI workspace' }))
    fireEvent.click(within(screen.getByTestId('ai-workspace-side-header')).getByRole('button', { name: 'Close AI workspace' }))
    noteWindow.unmount()
    expect(localStorage.getItem(SIDE_PANEL_OPEN)).toBe('true')
    expect(localStorage.getItem(SIDE_PANEL_EXPANDED)).toBe('true')
    expect(localStorage.getItem(SIDE_PANEL_WIDTH)).toBe('600')
  })

  it('does not replace the saved width when the app starts in a narrow window', async () => {
    localStorage.setItem(SIDE_PANEL_WIDTH, '720')
    vi.stubGlobal('innerWidth', 640)
    try {
      const narrowLaunch = render(<App />)
      const narrowPanel = await openSidePanel()
      expect(narrowPanel).toHaveStyle({ maxWidth: 'calc(100vw - 32px)' })
      expect(localStorage.getItem(SIDE_PANEL_WIDTH)).toBe('720')
      resizeSidePanel(100, 40)
      narrowLaunch.unmount()
      expect(localStorage.getItem(SIDE_PANEL_WIDTH)).toBe('720')
    } finally {
      vi.unstubAllGlobals()
    }

    render(<App />)
    expect(await screen.findByTestId('ai-workspace')).toHaveStyle({ width: '720px' })
  })

  it('keeps the panel hidden when AI is disabled and restores it after reenabling', async () => {
    localStorage.setItem(SIDE_PANEL_OPEN, 'true')
    mockCommandResults.get_settings = createSettings({ ai_features_enabled: false })
    const disabledLaunch = render(<App />)
    await screen.findByTestId('sidebar-top-nav')
    expect(screen.queryByTestId('ai-workspace')).not.toBeInTheDocument()
    expect(screen.queryByTestId('ai-workspace-floating-button')).not.toBeInTheDocument()
    expect(localStorage.getItem(SIDE_PANEL_OPEN)).toBe('true')
    disabledLaunch.unmount()

    mockCommandResults.get_settings = createSettings()
    render(<App />)
    expect(await screen.findByTestId('ai-workspace')).toBeInTheDocument()
  })
})
