import { beforeEach, describe, expect, it } from 'vitest'
import { db, service, signInAs, setUpTournament } from './helpers'
import {
  createBracket,
  deleteBracket,
  getLeaderboard,
  loadBracketById,
  saveBracket,
} from '@/app/tournament/[id]/actions'
import { saveResult } from '@/app/admin/tournament/[id]/actions'
import { ROUNDS } from '@/lib/bracket/constants'

const tournament = setUpTournament()

const PICKS = [
  { round: ROUNDS.OPENING, matchPosition: 0, winnerSeed: 9 },
  { round: ROUNDS.ROUND_OF_16, matchPosition: 0, winnerSeed: 1 },
]

const bracketInput = (changes = {}) => ({
  tournamentId: tournament.id,
  bracketId: null as string | null,
  isPublic: true,
  bracketName: 'My bracket',
  picks: PICKS,
  finalWinnerGames: 4,
  finalLoserGames: 2,
  ...changes,
})

async function saveAs(role: 'ann' | 'bob', changes = {}) {
  signInAs(role)
  const { bracket, error } = await saveBracket(bracketInput(changes))
  if (!bracket) throw new Error(error ?? 'No bracket returned')
  return bracket
}

const picksOf = async (bracketId: string) => {
  const { data } = await service
    .from('picks')
    .select('round, match_position, winner_seed')
    .eq('bracket_id', bracketId)
    .order('round')
  return data!.map((pick) => [pick.round, pick.match_position, pick.winner_seed])
}

describe('saving a bracket', () => {
  it('keeps the picks and the predicted final score', async () => {
    const { id } = await saveAs('ann')

    const { bracket, picks } = await loadBracketById(id)
    expect(bracket).toMatchObject({ name: 'My bracket', final_winner_games: 4, final_loser_games: 2 })
    expect(picks).toHaveLength(2)
    expect(await picksOf(id)).toEqual([[0, 0, 9], [1, 0, 1]])
  })

  it('replaces the old picks when saved again', async () => {
    const { id } = await saveAs('ann')
    await saveAs('ann', { bracketId: id, picks: [{ round: 0, matchPosition: 0, winnerSeed: 24 }] })

    expect(await picksOf(id)).toEqual([[0, 0, 24]])
  })

  it('needs a signed-in user', async () => {
    signInAs('visitor')
    expect((await saveBracket(bracketInput())).error).toBe('Not authenticated')
    expect((await createBracket(tournament.id, 'x')).error).toBe('Not authenticated')
  })
})

describe('once results are in', () => {
  let bracketId: string

  beforeEach(async () => {
    bracketId = (await saveAs('ann')).id
    signInAs('admin')
    expect(await saveResult(tournament.id, ROUNDS.OPENING, 0, 9, 24)).toEqual({ success: true })
  })

  it('locks picks and the final score, but still lets the owner rename', async () => {
    await saveAs('ann', {
      bracketId,
      bracketName: 'Renamed',
      picks: [{ round: 0, matchPosition: 0, winnerSeed: 24 }],
      finalLoserGames: 0,
    })

    const { bracket } = await loadBracketById(bracketId)
    expect(bracket).toMatchObject({ name: 'Renamed', final_loser_games: 2 })
    expect(await picksOf(bracketId)).toEqual([[0, 0, 9], [1, 0, 1]])
  })

  it('refuses new brackets', async () => {
    signInAs('bob')
    expect((await createBracket(tournament.id, 'Late')).error).toBe('Predictions are locked')
    expect((await saveBracket(bracketInput())).error).toMatch(/locked/)
  })

  it('refuses pick changes sent straight to the database', async () => {
    await db.ann.from('picks').update({ winner_seed: 24 }).eq('bracket_id', bracketId)
    await db.ann.from('picks').delete().eq('bracket_id', bracketId)
    await db.ann.from('picks').insert({ bracket_id: bracketId, round: 0, match_position: 1, winner_seed: 10 })

    expect(await picksOf(bracketId)).toEqual([[0, 0, 9], [1, 0, 1]])
  })
})

describe('other people’s brackets', () => {
  it('cannot be changed or deleted', async () => {
    const { id } = await saveAs('ann')

    signInAs('bob')
    expect((await saveBracket(bracketInput({ bracketId: id, bracketName: 'Taken' }))).error).toBeTruthy()
    expect((await deleteBracket(id)).error).toBeTruthy()
    await db.bob.from('brackets').update({ name: 'Taken' }).eq('id', id)
    await db.bob.from('brackets').delete().eq('id', id)
    await db.bob.from('picks').delete().eq('bracket_id', id)

    signInAs('ann')
    expect((await loadBracketById(id)).bracket?.name).toBe('My bracket')
    expect(await picksOf(id)).toHaveLength(2)
  })

  it('stay hidden while private', async () => {
    const { id } = await saveAs('ann', { isPublic: false })

    for (const role of ['visitor', 'bob'] as const) {
      expect((await db[role].from('brackets').select('id').eq('id', id)).data, role).toEqual([])
      expect((await db[role].from('picks').select('id').eq('bracket_id', id)).data, role).toEqual([])
      signInAs(role)
      expect((await getLeaderboard(tournament.id)).entries, role).toEqual([])
    }

    signInAs('ann')
    expect((await getLeaderboard(tournament.id)).userBracketIds).toEqual([id])
  })
})

it('deletes a bracket with its picks', async () => {
  const { id } = await saveAs('ann')

  expect(await deleteBracket(id)).toEqual({ success: true, tournamentId: tournament.id })
  expect((await loadBracketById(id)).bracket).toBeNull()
  expect(await picksOf(id)).toEqual([])
})
