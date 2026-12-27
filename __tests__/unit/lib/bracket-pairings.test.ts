import { describe, expect, it } from 'vitest'
import { getMatchParticipants } from '@/lib/bracket/logic'
import { MATCHES_PER_ROUND, OPENING_DISPLAY_ORDER, ROUNDS, getPickKey } from '@/lib/bracket/constants'

/** Play the whole bracket with the higher seed always winning, and list who met in each round. */
function playFavorites(playerCount: 16 | 24) {
  const picks = new Map<string, number>()
  const pairings: Record<number, string[]> = {}
  for (let round = playerCount === 16 ? ROUNDS.ROUND_OF_16 : ROUNDS.OPENING; round <= ROUNDS.CONSOLATION; round++) {
    pairings[round] = []
    for (let position = 0; position < MATCHES_PER_ROUND[round]; position++) {
      const { topSeed, bottomSeed } = getMatchParticipants(picks, round, position, playerCount)
      const [favorite, underdog] = [topSeed!, bottomSeed!].sort((a, b) => a - b)
      picks.set(getPickKey(round, position), favorite)
      pairings[round].push(`${favorite}v${underdog}`)
    }
  }
  return pairings
}

// The IFPA's published bracket, written out here rather than read from the app's constants
const LATER_ROUNDS = {
  [ROUNDS.ROUND_OF_16]: ['1v16', '8v9', '4v13', '5v12', '2v15', '7v10', '3v14', '6v11'],
  [ROUNDS.QUARTERS]: ['1v8', '4v5', '2v7', '3v6'],
  [ROUNDS.SEMIS]: ['1v4', '2v3'],
  [ROUNDS.FINALS]: ['1v2'],
  [ROUNDS.CONSOLATION]: ['3v4'],
}

describe('who plays whom', () => {
  it('follows the 24-player bracket', () => {
    expect(playFavorites(24)).toEqual({
      [ROUNDS.OPENING]: ['9v24', '10v23', '11v22', '12v21', '13v20', '14v19', '15v18', '16v17'],
      ...LATER_ROUNDS,
    })
  })

  it('follows the 16-player bracket', () => {
    expect(playFavorites(16)).toEqual(LATER_ROUNDS)
  })

  it('draws each opening match level with the round of 16 match it leads to', () => {
    OPENING_DISPLAY_ORDER.forEach((openingPosition, row) => {
      const picks = new Map([[getPickKey(ROUNDS.OPENING, openingPosition), 99]])
      expect(getMatchParticipants(picks, ROUNDS.ROUND_OF_16, row).bottomSeed).toBe(99)
    })
  })
})
