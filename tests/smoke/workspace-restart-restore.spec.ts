import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test, type Locator } from '@playwright/test'
import { createFixtureVaultCopy, openFixtureVault, removeFixtureVaultCopy } from '../helpers/fixtureVault'

const NOTE_TITLE = 'Workspace Restore Note'
const NOTE_STEM = 'workspace-restore-note'
const CARET_PARAGRAPH = 'Place the caret inside this paragraph before reloading.'
const CARET_OFFSET = 5

function paneWidth(pane: Locator) {
  return pane.evaluate((element) => element.getBoundingClientRect().width)
}

async function widenPane(pane: Locator, handle: Locator, key: 'ArrowLeft' | 'ArrowRight') {
  const initialWidth = await paneWidth(pane)
  for (let press = 0; press < 5; press++) await handle.press(key)
  await expect.poll(() => paneWidth(pane)).toBeGreaterThan(initialWidth + 16)
  return paneWidth(pane)
}

function caretOffset(paragraph: Locator) {
  return paragraph.evaluate((element) => {
    const selection = document.getSelection()
    return selection?.isCollapsed && element.contains(selection.anchorNode)
      ? selection.anchorOffset
      : null
  })
}

function scrollTop(scrollArea: Locator) {
  return scrollArea.evaluate((element) => element.scrollTop)
}

function addRestoreNote(vault: string, caretParagraphIndex: number) {
  const paragraphs = Array.from({ length: 120 }, (_, index) =>
    index === caretParagraphIndex ? CARET_PARAGRAPH : `Workspace restore paragraph ${index + 1}.`,
  )
  writeFileSync(
    path.join(vault, 'note', `${NOTE_STEM}.md`),
    `---\ntype: Note\n_organized: true\n---\n\n# ${NOTE_TITLE}\n\n${paragraphs.join('\n\n')}`,
  )
}

test.use({ viewport: { width: 1800, height: 900 } })

test('@smoke restores workspace panels and the active note position after reload', async ({ page }) => {
  test.setTimeout(75_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const vault = createFixtureVaultCopy()
  try {
    addRestoreNote(vault, 68)
    await openFixtureVault(page, vault, {
      expectedReadyTitle: NOTE_TITLE,
      installedAiAgents: ['claude_code'],
      preserveLocalStorage: true,
    })

    const sidebar = page.locator('.app__sidebar')
    const sidebarHandle = page.locator('.app__sidebar + button').and(
      page.getByRole('button', { name: 'Collapse sidebar', exact: true }),
    )
    const showSidebar = page.locator('.app__note-list').getByRole('button', { name: 'Expand sidebar', exact: true })
    const aiPanel = page.locator('[data-ai-workspace-mode="side"]')
    const expandAiPanel = aiPanel.getByRole('button', { name: 'Expand AI workspace', exact: true })
    const restoreAiPanel = aiPanel.getByRole('button', { name: 'Restore AI workspace panel', exact: true })

    await page.getByTestId('note-list-container').getByText(NOTE_TITLE, { exact: true }).click()
    const editor = page.locator('.bn-editor')
    const activeFile = page.getByTestId('breadcrumb-filename-trigger')
    const paragraph = editor.getByText(CARET_PARAGRAPH, { exact: true })
    const scrollArea = page.locator('.editor-scroll-area')
    await expect(activeFile).toHaveText(NOTE_STEM, { timeout: 15_000 })
    await expect(editor.getByRole('heading', { name: NOTE_TITLE, level: 1, exact: true })).toBeVisible()

    const sidebarWidth = await widenPane(sidebar, sidebarHandle, 'ArrowRight')
    await sidebar.getByRole('button', { name: 'Collapse sidebar', exact: true }).click()
    await expect(sidebar).toBeHidden()
    await expect(showSidebar).toBeVisible()

    await expect(aiPanel).toBeHidden()
    await page.getByTestId('ai-workspace-floating-button').click()
    await expect(expandAiPanel).toBeVisible()
    const aiPanelWidth = await widenPane(aiPanel, aiPanel.getByTestId('ai-workspace-left-resize'), 'ArrowLeft')

    await paragraph.click()
    await page.keyboard.press('Home')
    for (let press = 0; press < CARET_OFFSET; press++) await page.keyboard.press('ArrowRight')
    const scrollTopAtCaret = await scrollTop(scrollArea)
    await page.mouse.wheel(0, 160)
    await expect.poll(() => scrollTop(scrollArea)).toBeGreaterThan(scrollTopAtCaret + 100)
    await expect.poll(() => caretOffset(paragraph)).toBe(CARET_OFFSET)
    const savedScrollTop = await scrollTop(scrollArea)
    expect(savedScrollTop).toBeGreaterThan(300)

    await test.step('Restore the collapsed sidebar, open AI panel, and note position', async () => {
      await page.reload({ waitUntil: 'domcontentloaded' })
      await expect(activeFile).toHaveText(NOTE_STEM, { timeout: 15_000 })
      await expect(showSidebar).toBeVisible()
      await expect(sidebar).toBeHidden()
      await expect(expandAiPanel).toBeVisible()
      await expect.poll(() => paneWidth(aiPanel)).toBeCloseTo(aiPanelWidth, 0)
      await expect.poll(async () => Math.abs(await scrollTop(scrollArea) - savedScrollTop)).toBeLessThan(12)
      await editor.evaluate((element: HTMLElement) => element.focus({ preventScroll: true }))
      await expect.poll(() => caretOffset(paragraph)).toBe(CARET_OFFSET)
    })

    await test.step('Restore the reopened sidebar and the AI panel in fill mode', async () => {
      await showSidebar.click()
      await expect.poll(() => paneWidth(sidebar)).toBeCloseTo(sidebarWidth, 0)
      await expandAiPanel.click()
      await expect(restoreAiPanel).toBeVisible()
      await expect.poll(() => paneWidth(aiPanel)).toBeGreaterThan(aiPanelWidth + 100)

      await page.reload({ waitUntil: 'domcontentloaded' })
      await expect(sidebar).toBeVisible()
      await expect.poll(() => paneWidth(sidebar)).toBeCloseTo(sidebarWidth, 0)
      await expect(restoreAiPanel).toBeVisible()
      await expect.poll(() => paneWidth(aiPanel)).toBeGreaterThan(aiPanelWidth + 100)

      await restoreAiPanel.click()
      await expect(expandAiPanel).toBeVisible()
      await expect.poll(() => paneWidth(aiPanel)).toBeCloseTo(aiPanelWidth, 0)
    })
  } finally {
    removeFixtureVaultCopy(vault)
  }
})

test('@smoke restores the raw Markdown caret and scroll without changing the file', async ({ page }) => {
  test.setTimeout(60_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const vault = createFixtureVaultCopy()
  try {
    addRestoreNote(vault, 119)
    const notePath = path.join(vault, 'note', `${NOTE_STEM}.md`)
    const markdown = readFileSync(notePath, 'utf8')
    await openFixtureVault(page, vault, { expectedReadyTitle: NOTE_TITLE, preserveLocalStorage: true })
    await page.getByTestId('note-list-container').getByText(NOTE_TITLE, { exact: true }).click()
    await page.getByRole('button', { name: 'Open the raw editor', exact: true }).click()

    const raw = page.getByTestId('raw-editor-codemirror')
    const content = raw.locator('.cm-content')
    const scroller = raw.locator('.cm-scroller')
    const paragraph = raw.getByText(CARET_PARAGRAPH, { exact: true })
    await content.press('Control+End')
    await content.press('Home')
    for (let press = 0; press < CARET_OFFSET; press++) await content.press('ArrowRight')
    await expect.poll(() => caretOffset(paragraph)).toBe(CARET_OFFSET)
    const savedScrollTop = await scrollTop(scroller)
    expect(savedScrollTop).toBeGreaterThan(300)

    await page.reload({ waitUntil: 'domcontentloaded' })
    await expect(page.getByTestId('breadcrumb-filename-trigger')).toHaveText(NOTE_STEM, { timeout: 15_000 })
    await expect(raw).toBeVisible()
    await expect.poll(async () => Math.abs(await scrollTop(scroller) - savedScrollTop)).toBeLessThan(12)
    await content.evaluate((element: HTMLElement) => element.focus({ preventScroll: true }))
    await expect.poll(() => caretOffset(paragraph)).toBe(CARET_OFFSET)
    expect(readFileSync(notePath, 'utf8')).toBe(markdown)
  } finally {
    removeFixtureVaultCopy(vault)
  }
})
