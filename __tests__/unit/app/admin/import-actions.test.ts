import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { importTournament, previewTournamentImport } from '@/app/admin/actions'
import { createMatchPlayTournament } from '../../../fixtures/matchplay'
import { server } from '../../../mocks/server'

const REST = 'https://import-test.supabase.co/rest/v1'
const MATCH_PLAY = 'https://api.matchplay.events/api/tournaments/:id'

const session = vi.hoisted(() => ({ user: null as { id: string } | null }))

// The real Supabase client, so the real queries run. Only the login is faked.
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => {
    const client = createSupabaseClient('https://import-test.supabase.co', 'publishable-key', {
      auth: { persistSession: false },
    })
    client.auth.getUser = (async () => ({
      data: { user: session.user },
      error: null,
    })) as unknown as typeof client.auth.getUser
    return client
  },
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

let isAdmin: boolean
let existing: { id: string; name: string; players: { seed: number }[] }[]
let inserted: Record<string, unknown>
let matchPlayCalls: number

const rlsError = () =>
  HttpResponse.json(
    { code: '42501', message: 'new row violates row-level security policy for table "x"' },
    { status: 403 }
  )

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-27T12:00:00Z'), toFake: ['Date'] })
  session.user = { id: 'user-1' }
  isAdmin = true
  existing = []
  inserted = {}
  matchPlayCalls = 0
  vi.stubEnv('MATCHPLAY_API_TOKEN', 'test-token')
  vi.spyOn(console, 'error').mockImplementation(() => {})

  server.use(
    http.get(`${REST}/profiles`, () => HttpResponse.json({ is_admin: isAdmin })),
    http.get(`${REST}/tournaments`, ({ request }) => {
      const filter = new URL(request.url).searchParams.get('matchplay_id')
      return HttpResponse.json(filter === 'eq.101' ? existing : [])
    }),
    http.post(`${REST}/tournaments`, async ({ request }) => {
      inserted.tournament = await request.json()
      return HttpResponse.json({ id: 'new-id' }, { status: 201 })
    }),
    http.post(`${REST}/players`, async ({ request }) => {
      inserted.players = await request.json()
      return new HttpResponse(null, { status: 201 })
    }),
    http.get(MATCH_PLAY, () => {
      matchPlayCalls++
      return HttpResponse.json({ data: createMatchPlayTournament() })
    })
  )
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('access', () => {
  it.each([
    ['a visitor', null, false, 'Not authenticated'],
    ['a user who is not an admin', { id: 'user-1' }, false, 'Not authorized'],
  ])('turns away %s before doing anything', async (_, user, admin, message) => {
    session.user = user
    isAdmin = admin

    expect(await previewTournamentImport('101')).toEqual({ status: 'problem', message })
    expect(await importTournament('101', 'Michigan')).toEqual({ status: 'problem', message })
    expect(matchPlayCalls).toBe(0)
    expect(inserted).toEqual({})
  })

  it.each(['101/../../users', '', '101?x=1'])('rejects the ID %j', async (id) => {
    expect(await previewTournamentImport(id)).toMatchObject({ status: 'problem' })
    expect(await importTournament(id, 'Michigan')).toMatchObject({ status: 'problem' })
    expect(matchPlayCalls).toBe(0)
  })
})

describe('previewTournamentImport', () => {
  it('describes the tournament without saving anything', async () => {
    expect(await previewTournamentImport('101')).toMatchObject({
      status: 'ready',
      draft: { name: '2027 Michigan State Championship', state: 'Michigan', playerCount: 24 },
    })
    expect(inserted).toEqual({})
  })

  it('reports a tournament that already exists', async () => {
    existing = [{ id: 'old-id', name: 'Existing', players: [{ seed: 1 }] }]

    expect(await previewTournamentImport('101')).toEqual({
      status: 'exists',
      tournament: { id: 'old-id', name: 'Existing' },
      missingPlayers: false,
    })
    expect(matchPlayCalls).toBe(0)
  })

  it('flags an existing tournament whose players were never saved', async () => {
    existing = [{ id: 'old-id', name: 'Existing', players: [] }]

    expect(await previewTournamentImport('101')).toMatchObject({
      status: 'exists',
      missingPlayers: true,
    })
  })

  it('reports a link that Match Play does not know', async () => {
    server.use(http.get(MATCH_PLAY, () => HttpResponse.json({ message: 'x' }, { status: 404 })))

    expect(await previewTournamentImport('101')).toEqual({
      status: 'problem',
      message: 'Tournament not found on Match Play',
    })
  })
})

describe('importTournament', () => {
  it('saves the tournament and its players', async () => {
    expect(await importTournament('101', 'Michigan')).toEqual({
      status: 'created',
      tournamentId: 'new-id',
      warnings: [],
    })
    expect(inserted.tournament).toEqual({
      name: '2027 Michigan State Championship',
      state: 'Michigan',
      year: 2027,
      start_date: '2027-01-16T15:00:00.000Z',
      end_date: '2027-01-17T01:00:00.000Z',
      player_count: 24,
      tournament_type: 'open',
      timezone: 'America/New_York',
      matchplay_id: '101',
      status: 'upcoming',
      is_active: true,
      scoring_config: { opening: 1, round_of_16: 2, quarters: 3, semis: 4, finals: 5 },
    })
    expect(inserted.players).toHaveLength(24)
    expect(inserted.players).toContainEqual({
      tournament_id: 'new-id',
      name: 'Player 1',
      seed: 1,
      matchplay_id: '1000',
      ifpa_id: 5000,
    })
  })

  it('returns warnings that came up after the preview', async () => {
    server.use(
      http.get(MATCH_PLAY, () =>
        HttpResponse.json({ data: { ...createMatchPlayTournament(), status: 'started' } })
      )
    )

    expect(await importTournament('101', 'Michigan')).toMatchObject({
      status: 'created',
      warnings: [expect.stringContaining('Already started')],
    })
  })

  it('skips a tournament that was added since the preview', async () => {
    existing = [{ id: 'old-id', name: 'Existing', players: [{ seed: 1 }] }]

    expect(await importTournament('101', 'Michigan')).toMatchObject({ status: 'exists' })
    expect(inserted).toEqual({})
  })

  it('does not import when it cannot check for an existing tournament', async () => {
    server.use(http.get(`${REST}/tournaments`, () => HttpResponse.json({}, { status: 500 })))

    expect(await importTournament('101', 'Michigan')).toMatchObject({ status: 'problem' })
    expect(inserted).toEqual({})
  })

  it('rejects a state that is not on the list', async () => {
    expect(await importTournament('101', 'Narnia')).toMatchObject({ status: 'problem' })
    expect(inserted).toEqual({})
  })

  it('says so when the database access rules block the tournament', async () => {
    server.use(http.post(`${REST}/tournaments`, rlsError))

    expect(await importTournament('101', 'Michigan')).toEqual({
      status: 'problem',
      message: "The database's access rules don't let admins add tournaments",
    })
    expect(inserted.players).toBeUndefined()
  })

  it('says how to recover when only the players fail to save', async () => {
    server.use(http.post(`${REST}/players`, rlsError))

    expect(await importTournament('101', 'Michigan')).toMatchObject({
      status: 'created',
      tournamentId: 'new-id',
      warnings: [expect.stringContaining('Sync players')],
    })
  })
})
