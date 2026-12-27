import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { service, signInAs, setUpTournament } from './helpers'
import { getLeaderboard, saveBracket } from '@/app/tournament/[id]/actions'
import { importMatchPlayPlayers } from '@/app/admin/tournament/[id]/actions'
import { POST as syncResults } from '@/app/api/matchplay/results/route'

const tournament = setUpTournament({ matchplayId: '777' })

// Match Play's own ids: player 1009 is seed 9. Its seeds count from 0.
const players = Array.from({ length: 24 }, (_, index) => ({
  playerId: 1001 + index,
  name: `Match Play ${index + 1}`,
  status: 'active',
  ifpaId: 5001 + index,
  tournamentPlayer: { status: 'active', seed: index },
}))
const game = (index: number, winner: number, loser: number, points: string[]) => ({
  gameId: index, index, status: 'completed', bye: false,
  playerIds: [winner, loser], resultPositions: [winner, loser], resultPoints: points,
})

let games: ReturnType<typeof game>[]

beforeEach(() => {
  const realFetch = globalThis.fetch
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input)
    if (!url.includes('matchplay.events')) {
      return realFetch(input, init)
    }
    return Response.json({ data: url.includes('/games') ? games : { tournamentId: 777, players } })
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
})

const sync = async () => {
  signInAs('admin')
  const body = JSON.stringify({ tournamentId: tournament.id })
  const response = await syncResults(new NextRequest('http://localhost/api', { method: 'POST', body }))
  return response.json()
}

const savedResults = async () =>
  (await service
    .from('results')
    .select('round, match_position, winner_seed, loser_seed, winner_games, loser_games')
    .eq('tournament_id', tournament.id)).data

describe('syncing results from Match Play', () => {
  it('saves winners the right way round and scores brackets', async () => {
    signInAs('ann')
    await saveBracket({
      tournamentId: tournament.id, bracketId: null, isPublic: true, bracketName: 'Ann',
      picks: [{ round: 0, matchPosition: 0, winnerSeed: 9 }], finalWinnerGames: 4, finalLoserGames: 2,
    })

    games = [game(18, 1009, 1024, ['4.00', '1.00'])]
    expect(await sync()).toMatchObject({ success: true, imported: 1 })

    const [result] = (await savedResults())!
    expect(result).toEqual({
      round: 0, match_position: 0, winner_seed: 9, loser_seed: 24, winner_games: 4, loser_games: 1,
    })
    expect((await getLeaderboard(tournament.id)).entries[0].score).toBe(1)
  })

  it('updates a corrected result instead of adding another', async () => {
    games = [game(18, 1009, 1024, ['4.00', '1.00'])]
    await sync()
    games = [game(18, 1024, 1009, ['4.00', '3.00'])]
    await sync()

    expect(await savedResults()).toEqual([
      { round: 0, match_position: 0, winner_seed: 24, loser_seed: 9, winner_games: 4, loser_games: 3 },
    ])
  })
})

it('imports players from Match Play in seed order, ignoring names sent by the page', async () => {
  signInAs('admin')
  const sent = [{ name: 'Edited in the browser', seed: 5, matchplay_id: '1001', ifpa_id: null }]
  expect(await importMatchPlayPlayers(tournament.id, sent)).toEqual({ success: true, count: 24 })

  const { data } = await service
    .from('players').select('seed, name, ifpa_id').eq('tournament_id', tournament.id).order('seed')
  expect(data).toHaveLength(24)
  expect(data![0]).toEqual({ seed: 1, name: 'Match Play 1', ifpa_id: 5001 })
  expect(data![23]).toMatchObject({ seed: 24, name: 'Match Play 24' })
})
