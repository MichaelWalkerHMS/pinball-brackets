import { test, expect } from '@playwright/test'
import { loginAsAdmin, verifyLoggedIn } from './fixtures/auth'

/**
 * Previewing a real link calls Match Play from the server, which can't be mocked
 * here, and importing would add tournaments to the dev database. The unit tests in
 * __tests__/unit/app/admin cover those steps.
 */
test.describe('Admin tournament import', () => {
  test('opens from the dashboard and reports lines without a link', async ({ page }) => {
    await loginAsAdmin(page)
    // The URL changes before the redirect has finished, and leaving too early aborts the next page.goto
    await verifyLoggedIn(page)

    await page.goto('/admin')
    await page.getByRole('link', { name: 'Import from Match Play' }).click()
    await expect(page).toHaveURL('/admin/import')

    await page.getByLabel('Match Play links').fill('Michigan, no link yet')
    await page.getByRole('button', { name: 'Preview' }).click()
    await expect(page.getByRole('listitem').filter({ hasText: 'Michigan, no link yet' })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Import \d/ })).toHaveCount(0)
  })
})
