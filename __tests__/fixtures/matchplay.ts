import type { MatchPlayTournamentWithPlayers } from '@/lib/matchplay'

/** A Match Play tournament as the API returns it, with this many seeded players */
export function createMatchPlayTournament(playerCount = 24): MatchPlayTournamentWithPlayers {
  return {
    tournamentId: 101,
    name: '2027 Michigan State Championship',
    status: 'created',
    startDate: null,
    endDate: null,
    startUtc: '2027-01-16T15:00:00.000000Z',
    type: 'single_elimination',
    organizerId: 1,
    venueId: null,
    venueName: null,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    bracketSize: 32,
    players: Array.from({ length: playerCount }, (_, i) => ({
      playerId: 1000 + i,
      name: `Player ${i + 1}`,
      status: 'active',
      ifpaId: 5000 + i,
      claimedBy: null,
      tournamentPlayer: { status: 'active', seed: i, pointsAdjustment: 0 },
    })),
  }
}
