import { expect, test } from '@playwright/test'

test('remembers the note list presentation after reload', async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto('/')
  const gridButton = page.getByRole('button', { name: 'Grid view' })
  await expect(gridButton).toBeVisible({ timeout: 60_000 })
  await gridButton.click()
  await expect(gridButton).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('note-list-grid')).toBeVisible()

  await page.reload()
  await expect(page.getByTestId('note-list-grid')).toBeVisible({ timeout: 60_000 })
  await expect(gridButton).toHaveAttribute('aria-pressed', 'true')
  await gridButton.click()
  await expect(gridButton).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByTestId('note-list-grid')).toHaveCount(0)
})
