import { describe, expect, it } from 'vitest'
import { service, signInAs, setUpTournament } from './helpers'
import { getLeaderboard, saveBracket } from '@/app/tournament/[id]/actions'
import {
  clearAllResults,
  clearDownstreamResults,
  deleteResult,
  saveResult,
} from '@/app/admin/tournament/[id]/actions'
import { ROUNDS } from '@/lib/bracket/constants'

const tournament = setUpTournament()

type Pick = [round: number, position: number, winner: number]

async function addBracket(role: 'ann' | 'bob', name: string, picks: Pick[], finalScore = [4, 2]) {
  signInAs(role)
  const { bracket, error } = await saveBracket({
    tournamentId: tournament.id,
    bracketId: null,
    isPublic: true,
    bracketName: name,
    picks: picks.map(([round, matchPosition, winnerSeed]) => ({ round, matchPosition, winnerSeed })),
    finalWinnerGames: finalScore[0],
    finalLoserGames: finalScore[1],
  })
  if (!bracket) throw new Error(error ?? 'No bracket returned')
}

/** Name and score of each bracket, best first, as a visitor sees them. */
async function standings() {
  signInAs('visitor')
  const { entries } = await getLeaderboard(tournament.id)
  signInAs('admin')
  return entries.map((entry) => [entry.name, entry.score])
}

const savedRounds = async () => {
  const { data } = await service.from('results').select('round').eq('tournament_id', tournament.id).order('round')
  return data!.map((result) => result.round)
}

describe('scores after an admin changes results', () => {
  it('follow every save, correction, delete and clear', async () => {
    await addBracket('ann', 'Ann', [[ROUNDS.OPENING, 0, 9], [ROUNDS.ROUND_OF_16, 0, 1]])
    await addBracket('bob', 'Bob', [[ROUNDS.OPENING, 0, 24]])

    signInAs('admin')
    await saveResult(tournament.id, ROUNDS.OPENING, 0, 9, 24)
    await saveResult(tournament.id, ROUNDS.ROUND_OF_16, 0, 1, 9)
    expect(await standings()).toEqual([['Ann', 3], ['Bob', 0]])

    await deleteResult(tournament.id, ROUNDS.ROUND_OF_16, 0)
    expect(await standings()).toEqual([['Ann', 1], ['Bob', 0]])

    await saveResult(tournament.id, ROUNDS.OPENING, 0, 24, 9)
    expect(await standings()).toEqual([['Bob', 1], ['Ann', 0]])

    expect(await clearAllResults(tournament.id)).toEqual({ success: true, count: 1 })
    expect(await standings()).toEqual([['Ann', 0], ['Bob', 0]])
  })

  it('mark each pick right, wrong or undecided', async () => {
    await addBracket('ann', 'Ann', [[0, 0, 9], [0, 1, 10], [0, 2, 11]])

    signInAs('admin')
    await saveResult(tournament.id, 0, 0, 9, 24)
    await saveResult(tournament.id, 0, 1, 23, 10)

    const { data } = await service
      .from('picks')
      .select('is_correct, brackets!inner(tournament_id)')
      .eq('brackets.tournament_id', tournament.id)
      .order('match_position')
    expect(data!.map((pick) => pick.is_correct)).toEqual([true, false, null])
  })
})

describe('ties on points', () => {
  it('go to the right champion, then the closest final score ', async () => {
    // Each gets 5 points: from the final (5), or from five opening matches (1 each)
    await addBracket('ann', 'Wrong champion', [[0, 0, 9], [0, 1, 10], [0, 2, 11], [0, 3, 12], [0, 4, 13]])
    await addBracket('ann', 'Champion, off by 3', [[ROUNDS.FINALS, 0, 1]], [4, 0])
    await addBracket('bob', 'Champion, exact', [[ROUNDS.FINALS, 0, 1]], [4, 3])

    signInAs('admin')
    for (const [position, winner] of [9, 10, 11, 12, 13].entries()) {
      await saveResult(tournament.id, ROUNDS.OPENING, position, winner, 33 - winner)
    }
    await saveResult(tournament.id, ROUNDS.FINALS, 0, 1, 2, 4, 3)

    expect(await standings()).toEqual([
      ['Champion, exact', 5],
      ['Champion, off by 3', 5],
      ['Wrong champion', 5],
    ])
  })
})

describe('correcting an earlier round', () => {
  it('clears the rounds that depend on it', async () => {
    signInAs('admin')
    for (const round of [ROUNDS.QUARTERS, ROUNDS.SEMIS, ROUNDS.FINALS, ROUNDS.CONSOLATION]) {
      await saveResult(tournament.id, round, 0, 1, 2)
    }

    await clearDownstreamResults(tournament.id, ROUNDS.FINALS)
    expect(await savedRounds()).toEqual([ROUNDS.QUARTERS, ROUNDS.SEMIS, ROUNDS.FINALS, ROUNDS.CONSOLATION])

    await clearDownstreamResults(tournament.id, ROUNDS.QUARTERS)
    expect(await savedRounds()).toEqual([ROUNDS.QUARTERS])
  })
})

it('rejects impossible game counts', async () => {
  signInAs('admin')
  expect(await saveResult(tournament.id, ROUNDS.FINALS, 0, 1, 2, 5, 0)).toHaveProperty('error')
  expect(await saveResult(tournament.id, ROUNDS.FINALS, 0, 1, 2, 4, 4)).toHaveProperty('error')
  expect(await savedRounds()).toEqual([])
})
