import { expect, logIn, test } from './fixtures/test'

// Previewing a link calls Match Play from the server, which a browser test can't
// answer. __tests__/db/import.test.ts covers the import itself.
test('an admin can open the import page, and lines without a link are reported', async ({ page }) => {
  await logIn(page, 'admin')
  await page.goto('/admin')
  await page.getByRole('link', { name: 'Import from Match Play' }).click()
  await expect(page).toHaveURL('/admin/import')

  await page.getByLabel('Match Play links').fill('Michigan, no link yet')
  await page.getByRole('button', { name: 'Preview' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Michigan, no link yet' })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Import \d/ })).toHaveCount(0)
})
