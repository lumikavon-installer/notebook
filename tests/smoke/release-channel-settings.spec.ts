import { test, expect, type Page } from '@playwright/test'

async function openSettings(page: Page) {
  await page.getByTestId('status-settings').click()
  await expect(page.getByTestId('settings-panel')).toBeVisible()
  await page.getByRole('tab', { name: /Appearance|外观/ }).click()
}

test.describe('notebook language settings', () => {
  test('switches between Chinese and English and remembers the choice', async ({ page }) => {
    test.setTimeout(90_000)
    await page.goto('/')
    await expect(page).toHaveTitle('notebook')
    await expect(page.getByTestId('status-settings')).toBeVisible({ timeout: 60_000 })
    const setUpLater = page.getByRole('button', { name: 'Set up later' })
    if (await setUpLater.isVisible()) await setUpLater.click()
    await openSettings(page)

    await page.getByRole('tab', { name: /Sync|同步/ }).click()
    await expect(page.getByTestId('settings-release-channel')).toHaveCount(0)
    await expect(page.getByTestId('settings-automatic-update-checks')).toHaveCount(0)
    await expect(page.getByTestId('settings-pull-interval')).toBeVisible()
    await page.getByRole('tab', { name: /Appearance|外观/ }).click()
    await page.getByTestId('settings-ui-language').click()
    await page.getByRole('option', { name: '中文（简体） / Chinese' }).click()
    await expect(page.getByTestId('settings-panel')).toContainText('设置')
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')
    await page.keyboard.press('Escape')
    await openSettings(page)
    await expect(page.getByTestId('settings-ui-language')).toHaveAttribute('data-value', 'zh-CN')

    await page.getByTestId('settings-ui-language').click()
    await page.getByRole('option', { name: 'English / 英文' }).click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.getByTestId('settings-panel')).toContainText('Settings')
    await page.getByTestId('settings-save').click()
    await openSettings(page)
    await expect(page.getByTestId('settings-ui-language')).toHaveAttribute('data-value', 'en')
    await page.getByRole('tab', { name: /Sync|同步/ }).click()
    await expect(page.getByTestId('settings-release-channel')).toHaveCount(0)
    await page.getByRole('tab', { name: /Appearance|外观/ }).click()
  })
})
