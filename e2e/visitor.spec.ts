import { chooseTournament, expect, logIn, test } from './fixtures/test'

test('signing up from a tournament creates the account and the bracket', async ({ page, service, newTournament }) => {
  const tournament = await newTournament()
  await page.goto('/')
  await chooseTournament(page, tournament.name)
  await page.getByRole('button', { name: 'Create Bracket' }).click()

  const form = page.getByRole('dialog').locator('form')
  await form.getByLabel('Your Name').fill('New Player')
  await form.getByLabel('Email').fill(`signup-${Date.now()}@example.com`)
  await form.getByLabel('Password').fill('a-long-password')
  await form.locator('button[type="submit"]').click()

  await expect(page).toHaveURL(/\/bracket\/.+\/edit/)
  const { data } = await service
    .from('brackets')
    .select('user_id, profiles!brackets_user_id_fkey(display_name)')
    .eq('tournament_id', tournament.id)
  expect(data).toMatchObject([{ profiles: { display_name: 'New Player' } }])

  await service.auth.admin.deleteUser(data![0].user_id)
})

test('a wrong password shows an error', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('Email').fill('player0@example.com')
  await page.getByLabel('Password').fill('wrong-password')
  await page.getByRole('button', { name: 'Log In' }).click()

  await expect(page.getByText(/email or password is incorrect/)).toBeVisible()
  await expect(page).toHaveURL('/login')
})

test('logging out ends the session', async ({ page }) => {
  await logIn(page)
  await page.getByRole('button', { name: 'Log Out' }).click()
  await expect(page.getByRole('heading', { name: 'My Brackets' })).toHaveCount(0)

  await page.goto('/last-year')
  await expect(page).toHaveURL('/login')
})

test('public pages work', async ({ page }) => {
  const problems: string[] = []
  page.on('pageerror', (error) => problems.push(error.message))

  for (const path of ['/', '/about', '/faq', '/privacy', '/changelog', '/signup', '/forgot-password']) {
    const response = await page.goto(path)
    expect(response?.status(), path).toBe(200)
    await expect(page.getByRole('heading').first(), path).toBeVisible()
    await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Privacy Policy' }), path).toBeVisible()
  }
  expect(problems).toEqual([])
})

test('feedback reaches the admin', async ({ page, browser, service }) => {
  const message = `Browser test ${Date.now()}`
  await page.goto('/')
  await page.getByRole('button', { name: 'Feedback' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('button', { name: 'Send Feedback' })).toBeDisabled()
  await dialog.getByLabel('Your Message').fill(message)
  await dialog.getByRole('button', { name: 'Send Feedback' }).click()
  await expect(page.getByText('Thanks for your feedback!')).toBeVisible()

  const adminPage = await browser.newPage()
  await logIn(adminPage, 'admin')
  await adminPage.goto('/admin/feedback')
  await expect(adminPage.getByText(message)).toBeVisible()
  await adminPage.close()

  await service.from('feedback').delete().eq('message', message)
})
