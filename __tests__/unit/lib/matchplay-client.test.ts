import { afterEach, describe, expect, it, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { MatchPlayClient, safeMatchPlayCall } from '@/lib/matchplay/client'
import { MatchPlayError } from '@/lib/matchplay/types'
import { server } from '../../mocks/server'

const API = 'https://api.matchplay.events/api'

afterEach(() => vi.unstubAllEnvs())

describe('MatchPlayClient', () => {
  it('needs a token', () => {
    vi.stubEnv('MATCHPLAY_API_TOKEN', '')
    expect(() => new MatchPlayClient()).toThrow('MATCHPLAY_API_TOKEN environment variable is not set')
  })

  it('sends the token, and asks for players and completed games', async () => {
    const requests: string[] = []
    server.use(
      http.get(`${API}/*`, ({ request }) => {
        requests.push(`${request.headers.get('Authorization')} ${request.url.replace(API, '')}`)
        return HttpResponse.json({ data: 'the data' })
      })
    )
    const client = new MatchPlayClient('secret')

    expect(await client.getTournamentWithPlayers('123')).toBe('the data')
    expect(await client.getCompletedGames('123')).toBe('the data')
    expect(requests).toEqual([
      'Bearer secret /tournaments/123?includePlayers=true',
      'Bearer secret /tournaments/123/games?status=completed',
    ])
  })

  it('passes on the status and message of a refusal', async () => {
    server.use(
      http.get(`${API}/tournaments/123`, () =>
        HttpResponse.json({ message: 'Rate limit exceeded', code: 'RATE_LIMITED' }, { status: 429 })
      )
    )
    await expect(new MatchPlayClient('secret').getTournament('123')).rejects.toMatchObject({
      status: 429,
      message: 'Rate limit exceeded',
      code: 'RATE_LIMITED',
    })
  })

  it('copes with an error page that is not JSON', async () => {
    server.use(http.get(`${API}/tournaments/123`, () => new HttpResponse('Down', { status: 500 })))
    const request = new MatchPlayClient('secret').getTournament('123')
    await expect(request).rejects.toBeInstanceOf(MatchPlayError)
    await expect(request).rejects.toMatchObject({ status: 500 })
  })
})

describe('safeMatchPlayCall', () => {
  it('returns the data when the call works', async () => {
    expect(await safeMatchPlayCall(async () => 'the data', 'fetch games')).toEqual({ success: true, data: 'the data' })
  })

  it.each([
    ['Match Play’s own error', new MatchPlayError('Not found', 404), { error: 'Not found', status: 404 }],
    ['anything else', new Error('socket details'), { error: 'Failed to fetch games from Match Play', status: 502 }],
  ])('returns and logs %s', async (_, thrown, expected) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await safeMatchPlayCall(() => Promise.reject(thrown), 'fetch games')).toEqual({ success: false, ...expected })
    expect(log).toHaveBeenCalledOnce()
    log.mockRestore()
  })
})
