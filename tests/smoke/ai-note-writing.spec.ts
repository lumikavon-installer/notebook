import fs from 'fs'
import path from 'path'
import { expect, test, type Locator } from '@playwright/test'
import { createFixtureVaultCopy, openFixtureVault, removeFixtureVaultCopy } from '../helpers/fixtureVault'
import { triggerMenuCommand } from './testBridge'

async function submitScriptedResponse(dialog: Locator, submitLabel: string, text: string): Promise<void> {
  await dialog.page().evaluate((response) => {
    const stream = window.__mockAiStream
    if (!stream) throw new Error('The browser AI stream hook is unavailable')
    stream.setScript([{ kind: 'text', text: response }, { kind: 'done' }])
    const subscribe = stream.subscribe
    stream.subscribe = (release) => {
      stream.subscribe = subscribe
      const unsubscribe = subscribe.call(stream, release)
      // Let the app finish subscribing before it receives the completion chunk.
      queueMicrotask(() => stream.releaseUntil(2))
      return unsubscribe
    }
  }, text)
  await dialog.getByRole('button', { name: submitLabel, exact: true }).click()
}

async function selectEditorText(body: Locator, text: string): Promise<void> {
  await body.click()
  await body.evaluate((paragraph, selectedText) => {
    const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const from = (node.textContent ?? '').indexOf(selectedText)
      if (from < 0) continue
      const range = document.createRange()
      range.setStart(node, from)
      range.setEnd(node, from + selectedText.length)
      const selection = window.getSelection()
      if (!selection) throw new Error('The browser selection is unavailable')
      selection.removeAllRanges()
      selection.addRange(range)
      return
    }
    throw new Error(`Could not select "${selectedText}" in the note body`)
  }, text)
  await expect.poll(() => body.page().evaluate(() => window.getSelection()?.toString())).toBe(text)
}

function readSavedNote(notePath: string): string {
  return fs.existsSync(notePath) ? fs.readFileSync(notePath, 'utf8') : ''
}

test('@smoke AI writing inserts and names a blank note, rewrites a selection, and smart renames the file', async ({ page }) => {
  test.setTimeout(90_000)
  const vault = createFixtureVaultCopy()
  const title = 'Weekend Garden Plan'
  const generatedStem = 'weekend-garden-plan'
  const renamedStem = 'garden-watering-checklist'
  const opening = 'Check the soil first. '
  const selection = 'Water the plants somehow.'
  const ending = ' Leave the hose by the shed.'
  const replacement = 'Water each pot until it drains.'
  const rawReplacement = 'Water each pot at the base.'
  const originalBody = `${opening}${selection}${ending}`
  const rewrittenBody = `${opening}${replacement}${ending}`
  const finalBody = `${opening}${rawReplacement}${ending}`
  const generatedPath = path.join(vault, `${generatedStem}.md`)
  const renamedPath = path.join(vault, `${renamedStem}.md`)
  const editor = page.locator('.bn-editor')
  const filename = page.getByTestId('breadcrumb-filename-trigger')
  const heading = editor.getByRole('heading', { name: title, level: 1, exact: true })

  try {
    await openFixtureVault(page, vault, { installedAiAgents: ['claude_code'] })

    await test.step('Insert generated content with Ctrl+I and save under the generated title', async () => {
      await triggerMenuCommand(page, 'file-new-note')
      await expect(editor).toBeVisible({ timeout: 20_000 })
      await expect(filename).toHaveText(/^untitled-note-\d+(?:-\d+)?$/)
      await expect(editor).toHaveText('')
      const untitledPath = path.join(vault, `${(await filename.innerText()).trim()}.md`)
      await expect.poll(() => fs.existsSync(untitledPath)).toBe(true)
      await editor.locator('.bn-block-content').first().click()
      await page.keyboard.press('Control+i')

      const dialog = page.getByRole('dialog', { name: 'Insert with AI' })
      await dialog.getByRole('textbox', { name: 'Instruction' }).fill('Draft a short weekend garden plan.')
      await submitScriptedResponse(dialog, 'Send message', `# ${title}\n\n${originalBody}`)

      await expect(dialog).toBeHidden()
      await expect(heading).toBeVisible()
      await expect(editor.getByText(originalBody, { exact: true })).toBeVisible()
      await expect(filename).toHaveText(generatedStem)
      await expect.poll(() => readSavedNote(generatedPath)).toContain(`# ${title}\n\n${originalBody}`)
      expect(fs.existsSync(untitledPath)).toBe(false)
    })

    await test.step('Replace only the selected body text and save the result', async () => {
      const originalParagraph = editor.getByText(originalBody, { exact: true })
      await selectEditorText(originalParagraph, selection)
      await page.getByRole('button', { name: 'Rewrite selection with AI', exact: true }).click()

      const dialog = page.getByRole('dialog', { name: 'Rewrite selection with AI' })
      await dialog.getByRole('textbox', { name: 'Instruction' }).fill('Give a precise watering instruction.')
      await submitScriptedResponse(dialog, 'Send message', replacement)

      await expect(dialog).toBeHidden()
      await expect(heading).toBeVisible()
      await expect(editor.getByText(rewrittenBody, { exact: true })).toBeVisible()
      await expect(filename).toHaveText(generatedStem)
      await expect.poll(() => readSavedNote(generatedPath)).toContain(`# ${title}\n\n${rewrittenBody}`)
    })

    await test.step('Rewrite a selection in the raw editor', async () => {
      await page.getByRole('button', { name: 'Open the raw editor' }).click()
      const rawBody = page.locator('.cm-content').getByText(rewrittenBody, { exact: true })
      await selectEditorText(rawBody, replacement)
      await page.keyboard.press('Control+i')

      const dialog = page.getByRole('dialog', { name: 'Rewrite selection with AI' })
      await dialog.getByRole('textbox', { name: 'Instruction' }).fill('Focus on watering the roots.')
      await submitScriptedResponse(dialog, 'Send message', rawReplacement)

      await expect(dialog).toBeHidden()
      await expect.poll(() => readSavedNote(generatedPath)).toContain(`# ${title}\n\n${finalBody}`)
      await page.getByRole('button', { name: 'Return to the editor' }).click()
      await expect(editor.getByText(finalBody, { exact: true })).toBeVisible()
    })

    await test.step('Confirm Smart Rename from the note menu with the title and body intact', async () => {
      await page.getByTestId('breadcrumb-overflow-menu-trigger').click()
      await page.getByRole('menuitem', { name: 'Rename with AI', exact: true }).click()

      const dialog = page.getByRole('dialog', { name: 'Rename with AI' })
      await submitScriptedResponse(dialog, 'Generate', renamedStem)
      await expect(dialog.getByRole('textbox', { name: 'Filename' })).toHaveValue(renamedStem)
      expect(fs.existsSync(renamedPath)).toBe(false)
      await dialog.getByRole('button', { name: 'Rename', exact: true }).click()

      await expect(dialog).toBeHidden()
      await expect(filename).toHaveText(renamedStem)
      await expect(heading).toBeVisible()
      await expect(editor.getByText(finalBody, { exact: true })).toBeVisible()
      await expect.poll(() => readSavedNote(renamedPath)).toContain(`# ${title}\n\n${finalBody}`)
      expect(fs.existsSync(generatedPath)).toBe(false)
    })
  } finally {
    removeFixtureVaultCopy(vault)
  }
})

test('@smoke AI writing renders formulas on insertion and after reopening the note', async ({ page }) => {
  test.setTimeout(90_000)
  const vault = createFixtureVaultCopy()
  const inline = String.raw`\sqrt{x_1}`
  const variable = String.raw`\vec{F}`
  const display = String.raw`\frac{a+b}{c} = d`
  const editor = page.locator('.bn-editor')
  const title = 'Formula Notes'
  const notePath = path.join(vault, 'formula-notes.md')

  try {
    await openFixtureVault(page, vault, { installedAiAgents: ['claude_code'] })
    await triggerMenuCommand(page, 'file-new-note')
    await editor.locator('.bn-block-content').first().click()
    await page.keyboard.press('Control+i')
    const dialog = page.getByRole('dialog', { name: 'Insert with AI' })
    await dialog.getByRole('textbox', { name: 'Instruction' }).fill('Write a note with inline and display equations.')
    await submitScriptedResponse(dialog, 'Send message', [
      `# ${title}`,
      '',
      `Inline $${inline}$ and ${String.raw`\(${variable}\)`} in prose.`,
      String.raw`\[`,
      display,
      String.raw`\]`,
    ].join('\n'))

    await expect(dialog).toBeHidden()
    const inlineFormulas = editor.locator('.math--inline:has(.katex)')
    await expect(inlineFormulas).toHaveCount(2)
    await expect(inlineFormulas.nth(0)).toHaveAttribute('data-latex', inline)
    await expect(inlineFormulas.nth(1)).toHaveAttribute('data-latex', variable)
    await expect(editor.locator('.math--block:has(.katex)')).toHaveAttribute('data-latex', display)
    await expect.poll(() => readSavedNote(notePath)).toContain(`Inline $${inline}$ and $${variable}$ in prose.\n\n$$\n${display}\n$$`)

    const noteList = page.getByTestId('note-list-container')
    await noteList.getByText('Note B', { exact: true }).click()
    await noteList.getByText(title, { exact: true }).click()
    await expect(inlineFormulas.nth(0)).toHaveAttribute('data-latex', inline)
    await expect(inlineFormulas.nth(1)).toHaveAttribute('data-latex', variable)
    await expect(editor.locator('.math--block:has(.katex)')).toHaveAttribute('data-latex', display)

    await page.getByRole('button', { name: 'Open the raw editor' }).click()
    const rawLine = page.locator('.cm-line').filter({ hasText: 'in prose.' })
    await selectEditorText(rawLine, 'in prose.')
    await page.keyboard.press('Control+i')
    const rewrite = page.getByRole('dialog', { name: 'Rewrite selection with AI' })
    const rewritten = String.raw`\operatorname{div} F`
    await rewrite.getByRole('textbox', { name: 'Instruction' }).fill('End this paragraph with a formula.')
    await submitScriptedResponse(rewrite, 'Send message', `with ${String.raw`\(${rewritten}\)`}.`)
    await expect(rewrite).toBeHidden()
    await expect.poll(() => readSavedNote(notePath)).toContain(`and $${variable}$ with $${rewritten}$.`)
    await page.getByRole('button', { name: 'Return to the editor' }).click()
    await expect(inlineFormulas).toHaveCount(3)
    await expect(inlineFormulas.nth(2)).toHaveAttribute('data-latex', rewritten)
  } finally {
    removeFixtureVaultCopy(vault)
  }
})
