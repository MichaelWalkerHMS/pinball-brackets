import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildTournamentDraft, parseImportLinks } from '@/lib/matchplay'
import type { MatchPlayTournamentWithPlayers } from '@/lib/matchplay'
import { findState } from '@/lib/states'
import { createMatchPlayTournament } from '../../fixtures/matchplay'

describe('parseImportLinks', () => {
  it('reads plain links, links with extra paths, and spreadsheet rows', () => {
    const { links, unreadable } = parseImportLinks(
      [
        'https://app.matchplay.events/tournaments/101',
        '',
        'https://app.matchplay.events/tournaments/102/bracket?tab=1',
        'USA,Michigan,https://app.matchplay.events/tournaments/103,twitch.tv/x',
        'West Virginia\thttps://app.matchplay.events/tournaments/104\r',
      ].join('\n')
    )

    expect(links).toEqual([
      { matchplayId: '101', state: null },
      { matchplayId: '102', state: null },
      { matchplayId: '103', state: 'Michigan' },
      { matchplayId: '104', state: 'West Virginia' },
    ])
    expect(unreadable).toEqual([])
  })

  it('reads every link on a line and returns a repeated link once', () => {
    const { links } = parseImportLinks(
      'Ohio,https://app.matchplay.events/tournaments/1,https://app.matchplay.events/tournaments/2\n' +
        'https://app.matchplay.events/tournaments/1'
    )

    expect(links).toEqual([
      { matchplayId: '1', state: 'Ohio' },
      { matchplayId: '2', state: 'Ohio' },
    ])
  })

  it('ignores a state name inside another link', () => {
    const { links } = parseImportLinks(
      'https://app.matchplay.events/tournaments/1 twitch.tv/texas-pinball'
    )

    expect(links).toEqual([{ matchplayId: '1', state: null }])
  })

  it('reports lines without a tournament link instead of dropping them', () => {
    const { links, unreadable } = parseImportLinks(
      'https://matchplay.live/2027-ifpa-wnacs-tn\nTexas'
    )

    expect(links).toEqual([])
    expect(unreadable).toEqual(['https://matchplay.live/2027-ifpa-wnacs-tn', 'Texas'])
  })
})

describe('findState', () => {
  it.each([
    ['2027 West Virginia State Championship', 'West Virginia'],
    ['2027 West-Virginia Championship', 'West Virginia'],
    ['Kansas City Open Championship', null],
    ['ARKANSAS Open', 'Arkansas'],
    ['2027 Washington D.C. Championship', 'District of Columbia'],
    ['2027 Washington (DC) Championship', 'District of Columbia'],
    ['2027 Washington - D.C. Championship', 'District of Columbia'],
    ['2027 Washington State Championship', 'Washington'],
    ['Championnat du Québec', 'Quebec'],
    ['Kansas vs Missouri', null],
    ['2027 IFPA Championship', null],
  ])('%s -> %s', (text, expected) => {
    expect(findState(text)).toBe(expected)
  })
})

describe('buildTournamentDraft', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-27T12:00:00Z'), toFake: ['Date'] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  const build = (overrides: Partial<MatchPlayTournamentWithPlayers> = {}, players = 24) =>
    buildTournamentDraft({ ...createMatchPlayTournament(players), ...overrides })

  it('treats a 32 bracket as 24 players and takes the season from the start date', () => {
    expect(build()).toMatchObject({
      status: 'ready',
      draft: {
        name: '2027 Michigan State Championship',
        state: 'Michigan',
        season: 2027,
        startDate: '2027-01-16T15:00:00.000Z',
        endDate: '2027-01-17T01:00:00.000Z',
        playerCount: 24,
        tournamentType: 'open',
        warnings: [],
      },
    })
  })

  it('accepts a 16 bracket and recognizes a women\'s championship', () => {
    expect(
      build({ bracketSize: 16, name: "2027 Ohio Women's State Championship" }, 16)
    ).toMatchObject({ status: 'ready', draft: { playerCount: 16, tournamentType: 'womens' } })
  })

  it.each([
    ['an unsupported bracket size', { bracketSize: 8 }, 8, /bracket size 8/],
    ['no start date', { startUtc: null }, 24, /no start date/],
    ['no seeded players', {}, 0, /no seeded players/],
    ['too many players', { bracketSize: 16 }, 17, /17 active players/],
  ])('refuses %s', (_, overrides, players, message) => {
    expect(build(overrides, players)).toEqual({
      status: 'problem',
      message: expect.stringMatching(message),
    })
  })

  it('warns about another season, missing players and a tournament under way', () => {
    const result = build({ startUtc: '2026-01-17T15:00:00Z', status: 'completed' }, 20)

    expect(result.status === 'ready' && result.draft.warnings).toEqual([
      expect.stringContaining('2026 season'),
      expect.stringContaining('20 of 24'),
      expect.stringContaining('Already started'),
    ])
  })
})
