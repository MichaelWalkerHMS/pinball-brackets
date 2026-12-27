import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { service, signInAs } from './helpers'
import { importTournament, previewTournamentImport } from '@/app/admin/actions'
import { createMatchPlayTournament } from '../fixtures/matchplay'

const MATCHPLAY_ID = '888'

const saved = async () =>
  (await service
    .from('tournaments')
    .select('id, name, state, year, player_count, tournament_type, players(seed, name)')
    .eq('matchplay_id', MATCHPLAY_ID)).data!

beforeEach(() => {
  const realFetch = globalThis.fetch
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input)
    return url.includes('matchplay.events')
      ? Response.json({ data: createMatchPlayTournament() })
      : realFetch(input, init)
  })
})
afterEach(async () => {
  vi.unstubAllGlobals()
  await service.from('tournaments').delete().eq('matchplay_id', MATCHPLAY_ID)
})

it('lets an admin import a tournament once, with its players', async () => {
  signInAs('admin')
  expect(await previewTournamentImport(MATCHPLAY_ID)).toMatchObject({ status: 'ready' })
  expect(await saved()).toEqual([])

  expect(await importTournament(MATCHPLAY_ID, 'Michigan')).toMatchObject({ status: 'created' })
  expect(await importTournament(MATCHPLAY_ID, 'Michigan')).toMatchObject({
    status: 'exists',
    missingPlayers: false,
  })

  const tournaments = await saved()
  expect(tournaments).toHaveLength(1)
  expect(tournaments[0]).toMatchObject({
    name: '2027 Michigan State Championship',
    state: 'Michigan',
    year: 2027,
    player_count: 24,
    tournament_type: 'open',
  })
  expect(tournaments[0].players).toHaveLength(24)
  expect(tournaments[0].players).toContainEqual({ seed: 1, name: 'Player 1' })
})
