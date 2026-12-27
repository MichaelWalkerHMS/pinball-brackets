import { test, expect } from '@playwright/test'
import { loginAsAdmin, verifyLoggedIn } from './fixtures/auth'
import {
  createServiceClient,
  createTestMarker,
  createTestQuestion,
  deleteFAQByQuestion,
  deleteOldTestFAQs,
  removeTestMarkers,
} from './fixtures/content'

test.describe('Admin CMS', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsAdmin(page)
    // The URL changes before the redirect has finished, and leaving too early aborts the next page.goto
    await verifyLoggedIn(page)
  })

  test('dashboard links to the page and FAQ editors', async ({ page }) => {
    await page.goto('/admin/content')
    // Scoped to main because the site footer also links to About and FAQ
    await page.getByRole('main').getByRole('link', { name: /About/ }).click()
    await expect(page).toHaveURL('/admin/content/about')

    await page.getByRole('link', { name: /Back to Content/ }).click()
    await expect(page).toHaveURL('/admin/content')
    await page.getByRole('link', { name: /Frequently Asked Questions/ }).click()
    await expect(page).toHaveURL('/admin/content/faq')
  })

  test('preview shows unsaved edits', async ({ page }) => {
    await page.goto('/admin/content/about')
    await page.getByLabel('Page Title').click()
    await page.keyboard.press('End')
    await page.keyboard.type(' (unsaved draft)')

    await page.getByRole('button', { name: 'Preview' }).click()
    await expect(page.getByRole('heading', { name: /\(unsaved draft\)$/ })).toBeVisible()

    await page.getByRole('button', { name: 'Edit' }).click()
    await expect(page.getByLabel('Page Title')).toHaveValue(/\(unsaved draft\)$/)
  })

  // These tests write to content that every browser shares, so they run in one browser
  // and clean up through the database, which works even if the page is stuck or closed.
  test.describe('saving changes', () => {
    const supabase = createServiceClient()

    test.beforeEach(({}, testInfo) => {
      test.skip(testInfo.project.name !== 'chromium', 'Writes shared content, so runs in one browser')
      test.skip(!supabase, 'Needs SUPABASE_SERVICE_KEY in .env.test to clean up')
    })

    test.describe('page content', () => {
      let savedContent: string

      test.beforeEach(async () => {
        savedContent = await removeTestMarkers(supabase!, 'about')
      })

      test.afterEach(async () => {
        if (supabase && test.info().status !== 'skipped') await removeTestMarkers(supabase, 'about')
      })

      test('saves an edit to a page', async ({ page }) => {
        const marker = createTestMarker()
        const contentArea = page.getByLabel(/Content/)
        const saveButton = page.getByRole('button', { name: 'Save Changes' })

        await page.goto('/admin/content/about')
        // Stop before saving if the app and the cleanup use different databases
        await expect(contentArea).toHaveValue(savedContent)
        await expect(saveButton).toBeDisabled()

        await contentArea.click()
        await page.keyboard.press('End')
        await page.keyboard.type(marker)
        await saveButton.click()
        await expect(page.getByText('Changes saved successfully!')).toBeVisible()

        await page.reload()
        await expect(contentArea).toHaveValue(new RegExp(marker.trim()))
      })
    })

    test.describe('FAQ', () => {
      let question: string

      test.beforeEach(async () => {
        await deleteOldTestFAQs(supabase!)
        question = createTestQuestion()
      })

      test.afterEach(async () => {
        if (supabase && test.info().status !== 'skipped') await deleteFAQByQuestion(supabase, question)
      })

      test('adds and deletes a FAQ item', async ({ page }) => {
        await page.goto('/admin/content/faq')
        await page.getByRole('button', { name: /Add New FAQ/i }).click()
        await page.getByPlaceholder('Enter the question...').fill(question)
        await page.getByPlaceholder('Enter the answer...').fill('This is a test answer for E2E testing.')
        await page.getByRole('button', { name: 'Add FAQ' }).click()

        const questionButton = page.getByRole('button', { name: question })
        await expect(questionButton).toBeVisible({ timeout: 10000 })

        page.on('dialog', (dialog) => dialog.accept())
        await questionButton.locator('..').getByRole('button', { name: /delete/i }).click()
        await expect(questionButton).not.toBeVisible({ timeout: 10000 })
      })
    })
  })
})

test('admin content requires logging in', async ({ page }) => {
  await page.goto('/admin/content')
  await expect(page).toHaveURL(/\/login/)
})
