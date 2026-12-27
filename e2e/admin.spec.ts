import { expect, logIn, test } from './fixtures/test'

test('admin pages are closed to everyone else', async ({ page, newTournament }) => {
  const { id } = await newTournament()
  const pages = ['/admin', '/admin/tournament/new', '/admin/import', `/admin/tournament/${id}`, '/admin/content', '/admin/feedback']

  for (const path of pages) {
    await page.goto(path)
    await expect(page, path).toHaveURL('/login')
  }

  await logIn(page)
  await expect(page.getByRole('link', { name: 'Admin' })).toHaveCount(0)
  for (const path of pages) {
    await page.goto(path)
    await expect(page, path).toHaveURL('/')
  }
})

test('an edited page shows up on the site', async ({ page, service }) => {
  const { data: original } = await service.from('site_content').select('content').eq('page_slug', 'about').single()
  const addition = `Edited by a test ${Date.now()}`

  await logIn(page, 'admin')
  await page.goto('/admin/content/about')
  await page.getByLabel(/Content/).fill(`${original!.content}\n\n${addition}`)
  await page.getByRole('button', { name: 'Preview' }).click()
  await expect(page.getByText(addition)).toBeVisible()
  await page.getByRole('button', { name: 'Edit' }).click()
  await page.getByRole('button', { name: 'Save Changes' }).click()
  await expect(page.getByText('Changes saved successfully!')).toBeVisible()

  await page.goto('/about')
  await expect(page.getByText(addition)).toBeVisible()

  await service.from('site_content').update({ content: original!.content }).eq('page_slug', 'about')
})

test('an admin can add and delete a question', async ({ page }) => {
  const question = `Test question ${Date.now()}`
  await logIn(page, 'admin')
  await page.goto('/admin/content/faq')
  await page.getByRole('button', { name: /Add New FAQ/ }).click()
  await page.getByPlaceholder('Enter the question...').fill(question)
  await page.getByPlaceholder('Enter the answer...').fill('An answer.')
  await page.getByRole('button', { name: 'Add FAQ' }).click()
  await expect(page.getByRole('button', { name: question })).toBeVisible()

  await page.goto('/faq')
  await expect(page.getByText(question)).toBeVisible()

  await page.goto('/admin/content/faq')
  page.on('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: question }).locator('..').getByRole('button', { name: /delete/i }).click()
  await expect(page.getByRole('button', { name: question })).toHaveCount(0)

  // The row leaves the screen either way, so check that it's gone from the site
  await page.goto('/faq')
  await expect(page.getByRole('heading', { name: 'Frequently Asked Questions' })).toBeVisible()
  await expect(page.getByText(question)).toHaveCount(0)
})
