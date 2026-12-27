import { test as base, expect, type Locator, type Page } from '@playwright/test'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { getCurrentSeason } from '../../src/lib/season'
import { addTournament } from '../../src/scripts/local-db-seed'
import { PLAYER_NAMES } from '../../src/scripts/michigan-tournament'

interface Fixtures {
  /** Skips every access rule. Only for setting up and cleaning up. */
  service: SupabaseClient
  /** Tournaments made with this belong to one test, and are deleted after it. */
  newTournament: (options?: { playerCount?: 16 | 24; year?: number }) => Promise<{ id: string; name: string }>
}

export const test = base.extend<Fixtures>({
  service: async ({}, provide) => {
    await provide(createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_KEY!))
  },
  newTournament: async ({ service }, provide, testInfo) => {
    const ids: string[] = []
    await provide(async ({ playerCount = 24, year = getCurrentSeason() } = {}) => {
      const name = `${testInfo.title.slice(0, 40)} ${testInfo.testId.slice(-6)}-${ids.length}`
      const id = await addTournament(service, { name, state: 'Utah', year, playerCount })
      ids.push(id)
      return { id, name }
    })
    await service.from('tournaments').delete().in('id', ids)
  },
})

export { expect }

export async function logIn(page: Page, account: 'player' | 'admin' = 'player') {
  const email = account === 'admin' ? 'admin@example.com' : `player${test.info().parallelIndex}@example.com`
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(process.env.TEST_PASSWORD!)
  await page.getByRole('button', { name: 'Log In' }).click()
  // The heading, not the URL, because the URL changes before the page has loaded
  await expect(page.getByRole('heading', { name: 'My Brackets' })).toBeVisible()
}

/** Pick a tournament on the home page, signed in or not. */
export async function chooseTournament(page: Page, name: string) {
  await page.getByRole('combobox').first().selectOption('Utah')
  await page.getByRole('combobox').nth(1).selectOption({ label: name })
}

export async function createBracket(page: Page, tournamentName: string) {
  await chooseTournament(page, tournamentName)
  await expect(page.getByPlaceholder('Enter bracket name')).toHaveValue(/.+/)
  await page.getByRole('button', { name: 'Create Bracket' }).click()
  await expect(page).toHaveURL(/\/bracket\/.+\/edit/)
}

/** Every place a player appears in the bracket. A pick adds them to the next round. */
export function slots(page: Page, seed: number): Locator {
  return page.getByText(PLAYER_NAMES[seed - 1], { exact: true })
}

export async function pick(page: Page, seed: number) {
  await slots(page, seed).last().click()
}

export async function save(page: Page) {
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Saved!')).toBeVisible()
}
