import { getCurrentSeason } from '../src/lib/season'
import { createBracket, expect, logIn, pick, save, slots, test } from './fixtures/test'

test('a prediction is saved, scored and ranked', async ({ page, browser, newTournament }) => {
  const tournament = await newTournament()
  await logIn(page)
  await createBracket(page, tournament.name)

  // Seed 9 to beat 24, then to upset seed 8
  await expect(slots(page, 9)).toHaveCount(1)
  await pick(page, 9)
  await expect(slots(page, 9)).toHaveCount(2)
  await pick(page, 9)
  await page.getByPlaceholder('Bracket name (optional)').fill('My prediction')
  await save(page)

  await page.reload()
  await expect(slots(page, 9)).toHaveCount(3)
  const bracketUrl = page.url().replace('/edit', '')

  const adminPage = await browser.newPage()
  await logIn(adminPage, 'admin')
  await adminPage.goto(`/admin/tournament/${tournament.id}?tab=results`)
  await slots(adminPage, 9).click()
  await expect(adminPage.getByRole('button', { name: /^Opening Round/ })).toContainText('1/8')
  await adminPage.close()

  await page.goto(`/tournament/${tournament.id}`)
  await expect(page.getByText('Locked - Results Coming In')).toBeVisible()
  // Rank, name and score
  await expect(page.getByRole('link', { name: /My prediction/ })).toHaveText(/^1.*My prediction.*1$/)

  await page.goto(bracketUrl)
  await expect(page.getByText('Correct pick!')).toHaveCount(1)
})

test('changing a pick clears it from the later rounds', async ({ page, newTournament }) => {
  const tournament = await newTournament({ playerCount: 16 })
  await logIn(page)
  await createBracket(page, tournament.name)

  // 16 players start in the round of 16, with 1 against 16
  await expect(page.getByRole('heading', { name: 'Round of 16' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Opening Round' })).toHaveCount(0)
  await pick(page, 1)
  await expect(slots(page, 1)).toHaveCount(2)
  await pick(page, 1)
  await expect(slots(page, 1)).toHaveCount(3)

  await pick(page, 16)
  await expect(slots(page, 1)).toHaveCount(1)
  await expect(slots(page, 16)).toHaveCount(2)
})

test('a private bracket is hidden from everyone else', async ({ page, browser, newTournament }) => {
  const tournament = await newTournament()
  await logIn(page)
  await createBracket(page, tournament.name)
  await page.getByPlaceholder('Bracket name (optional)').fill('Secret bracket')
  await page.getByRole('button', { name: 'Make private' }).click()
  await page.getByRole('button', { name: 'Got it' }).click()
  await save(page)

  const leaderboard = `/tournament/${tournament.id}`
  await page.goto(leaderboard)
  await expect(page.getByText('Secret bracket')).toBeVisible()

  const visitor = await browser.newPage()
  await visitor.goto(leaderboard)
  await expect(visitor.getByText('Predictions Open')).toBeVisible()
  await expect(visitor.getByText('Secret bracket')).toHaveCount(0)
  await visitor.close()
})

test('a player can delete a bracket', async ({ page, newTournament }) => {
  const tournament = await newTournament()
  await logIn(page)
  await createBracket(page, tournament.name)
  await page.getByPlaceholder('Bracket name (optional)').fill('Delete me')
  await save(page)

  await page.getByRole('button', { name: 'Delete Bracket' }).click()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await page.getByRole('button', { name: 'Delete Bracket' }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()

  await expect(page).toHaveURL('/')
  await expect(page.getByRole('heading', { name: 'My Brackets' })).toBeVisible()
  await expect(page.getByText('Delete me')).toHaveCount(0)
})

test('matchup analysis compares two players', async ({ page, newTournament }) => {
  // Stands in for our own API route, so the test needs no IFPA key and no live rankings
  await page.route('**/api/ifpa/head-to-head?**', (route) =>
    route.fulfill({
      json: {
        player1: { ifpaId: 1009, ifpaRank: 490, ifpaRating: 1766, matchplayRating: 1705 },
        player2: { ifpaId: 1024, ifpaRank: 2668, ifpaRating: 1434, matchplayRating: 1630 },
        record: { player1Wins: 27, player2Wins: 5, ties: 1 },
        recentMeetings: [
          { tournamentName: 'Test Open', date: '2026-01-17', player1Finish: 2, player2Finish: 12 },
        ],
      },
    })
  )
  const tournament = await newTournament()
  await logIn(page)
  await createBracket(page, tournament.name)

  await page.getByRole('button', { name: 'Matchup Analysis' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Matchup Analysis' })
  await expect(dialog.locator('a[href*="ifpapinball.com/players"]')).toHaveCount(2)
  await expect(dialog.getByText('#490')).toBeVisible()
  await expect(dialog.getByText('27 – 5')).toBeVisible()
  await expect(dialog.getByText('Test Open')).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('a player can make and save a pick', async ({ page, newTournament }) => {
    const tournament = await newTournament()
    await logIn(page)
    await createBracket(page, tournament.name)

    await slots(page, 9).tap()
    await expect(slots(page, 9)).toHaveCount(2)
    await save(page)

    await page.reload()
    await expect(slots(page, 9)).toHaveCount(2)

    await page.goto('/')
    await page.getByRole('button', { name: 'Menu' }).tap()
    await page.getByRole('button', { name: 'Log Out' }).tap()
    await expect(page.getByRole('heading', { name: 'My Brackets' })).toHaveCount(0)
  })
})

test('last season’s leaderboards stay reachable', async ({ page, newTournament }) => {
  const tournament = await newTournament({ year: getCurrentSeason() - 1 })

  await logIn(page)
  await expect(page.getByText(tournament.name)).toHaveCount(0)
  await page.getByRole('link', { name: "See last year's brackets" }).click()
  await expect(page).toHaveURL('/last-year')
  await page.locator(`a[href^="/tournament/${tournament.id}"]`).click()
  await expect(page.getByText('Season Over')).toBeVisible()
  await page.getByRole('link', { name: /Back/ }).click()
  await expect(page).toHaveURL('/last-year')
})
