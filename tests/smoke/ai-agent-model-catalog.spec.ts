import { expect, test } from '@playwright/test'
import { createFixtureVaultCopy, openFixtureVault, removeFixtureVaultCopy } from '../helpers/fixtureVault'

test('refreshes injected OpenCode models and keeps them through a partial catalog response', async ({ page }) => {
  test.setTimeout(60_000)
  const vault = createFixtureVaultCopy()
  const injected = 'magpie/auto/notebook-fixture'
  try {
    await openFixtureVault(page, vault, { installedAiAgents: ['opencode', 'codex'] })
    await page.getByTestId('note-list-container').getByText('Note B', { exact: true }).click()
    await page.getByRole('button', { name: 'Open the AI panel', exact: true }).click()

    const trigger = page.getByTestId('ai-workspace-target-trigger')
    const models = page.getByRole('listbox', { name: 'AI target', exact: true })
    await expect(trigger).toHaveAttribute('aria-busy', 'false')

    await page.evaluate((id) => {
      const handlers = window.__mockHandlers
      if (!handlers) throw new Error('Missing mock handlers')
      handlers.get_ai_agent_model_catalog = () => [{
        agent: 'opencode', models: [{ id: 'openai/gpt-5.4', label: 'openai/gpt-5.4' }, { id, label: id }],
      }]
    }, injected)

    await trigger.click()
    await expect(models.getByRole('option', { name: 'OpenCode, openai/gpt-5.4', exact: true })).toBeVisible()
    const injectedOption = models.getByRole('option', { name: `OpenCode, ${injected}`, exact: true })
    await expect(injectedOption).toBeVisible()
    await injectedOption.click()
    await expect(trigger).toHaveAccessibleName(`AI target: OpenCode, Model: ${injected}`)
    await expect(trigger).toBeFocused()

    await page.evaluate((id) => {
      const handlers = window.__mockHandlers
      if (!handlers) throw new Error('Missing mock handlers')
      let initialResponse = true
      handlers.get_ai_agent_model_catalog = () => {
        const models = [{ id: 'openai/gpt-5.4', label: 'openai/gpt-5.4' }]
        if (!initialResponse) models.push({ id, label: id })
        initialResponse = false
        return [
          { agent: 'opencode', models },
          { agent: 'codex', models: [{ id: 'fixture-codex-model', label: 'Fixture Codex Model' }] },
        ]
      }
    }, injected)

    await trigger.click()
    await expect(models.getByRole('option', { name: 'Codex, Fixture Codex Model', exact: true })).toBeVisible()
    await expect(models.getByRole('option', { name: `OpenCode, ${injected}`, selected: true })).toBeVisible()
  } finally {
    removeFixtureVaultCopy(vault)
  }
})
