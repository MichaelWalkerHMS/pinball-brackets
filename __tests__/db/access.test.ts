import { describe, expect, it } from 'vitest'
import { NextRequest } from 'next/server'
import { db, service, signInAs, setUpTournament, userId, type Role } from './helpers'
import { createBracket, saveBracket } from '@/app/tournament/[id]/actions'
import { saveResult } from '@/app/admin/tournament/[id]/actions'
import * as tournamentActions from '@/app/admin/actions'
import * as resultActions from '@/app/admin/tournament/[id]/actions'
import * as contentActions from '@/app/admin/content/actions'
import { deleteFeedback } from '@/app/admin/feedback/actions'
import { GET as fetchTournament } from '@/app/api/matchplay/tournament/route'
import { GET as fetchPlayers } from '@/app/api/matchplay/players/route'
import { POST as syncResults } from '@/app/api/matchplay/results/route'
import { POST as syncAllResults } from '@/app/api/matchplay/bulk-results/route'
import { GET as previewAllPlayers } from '@/app/api/matchplay/bulk-players-preview/route'
import { POST as applyAllPlayers } from '@/app/api/matchplay/bulk-players-apply/route'

const tournament = setUpTournament()
const NOBODY = '00000000-0000-0000-0000-000000000000'

describe('admin server code', () => {
  // Listed from the files themselves, so a new admin action is covered automatically
  const actions = Object.entries({
    ...tournamentActions, ...resultActions, ...contentActions,
  }) as [string, (...args: unknown[]) => Promise<{ error?: string }>][]

  it.each(actions)('%s refuses visitors and players', async (_name, action) => {
    // Every action takes an id or a form first, and must refuse before looking at it
    for (const [role, error] of [['visitor', 'Not authenticated'], ['ann', 'Not authorized']] as const) {
      signInAs(role)
      expect(await action(NOBODY, [], 0, 0, 0)).toEqual({ error })
    }
  })

  const routes = { fetchTournament, fetchPlayers, syncResults, syncAllResults, previewAllPlayers, applyAllPlayers }
  it.each(Object.entries(routes))('%s refuses visitors and players', async (name, handler) => {
    const method = /^(sync|apply)/.test(name) ? 'POST' : 'GET'
    for (const [role, status] of [['visitor', 401], ['ann', 403]] as const) {
      signInAs(role)
      const request = new NextRequest('http://localhost/api', { method, body: method === 'POST' ? '{}' : undefined })
      expect((await (handler as (r: NextRequest) => Promise<Response>)(request)).status, role).toBe(status)
    }
  })
})

describe('writing straight to the database', () => {
  // What each table would need to accept if its access rules were missing
  const rows = () => ({
    tournaments: { name: 'x', state: 'Utah', year: 2027, start_date: '2027-01-16', end_date: '2027-01-17', player_count: 16, scoring_config: {} },
    players: { tournament_id: tournament.id, name: 'x', seed: 99 },
    results: { tournament_id: tournament.id, round: 0, match_position: 0, winner_seed: 9, loser_seed: 24 },
    seeding_change_log: { tournament_id: tournament.id, changed_by: userId.ann, change_type: 'add', affected_seeds: [1], description: 'x' },
    site_content: { page_slug: 'x', title: 'x', content: 'x' },
    faq_items: { question: 'x', answer: 'x', sort_order: 99 },
  })

  it.each(Object.keys(rows()) as (keyof ReturnType<typeof rows>)[])('only admins can add to %s', async (table) => {
    for (const role of ['visitor', 'ann'] as Role[]) {
      const { error } = await db[role].from(table).insert(rows()[table])
      expect(error?.code, role).toBe('42501') // permission denied, not some other failure
    }
  })

  it('only admins can change or remove tournaments, players and results', async () => {
    signInAs('admin')
    await saveResult(tournament.id, 0, 0, 9, 24)

    for (const role of ['visitor', 'ann'] as Role[]) {
      await db[role].from('tournaments').update({ name: 'Changed' }).eq('id', tournament.id)
      await db[role].from('tournaments').delete().eq('id', tournament.id)
      await db[role].from('players').delete().eq('tournament_id', tournament.id)
      await db[role].from('results').update({ winner_seed: 24 }).eq('tournament_id', tournament.id)
      await db[role].from('results').delete().eq('tournament_id', tournament.id)
    }

    const { data } = await service
      .from('tournaments').select('name, players(count), results(winner_seed)').eq('id', tournament.id).single()
    expect(data).toEqual({ name: 'Database test', players: [{ count: 24 }], results: [{ winner_seed: 9 }] })
  })

  it('feedback can be sent by anyone, but only admins can read or delete it', async () => {
    const message = `Access test ${tournament.id}`
    expect((await db.visitor.from('feedback').insert({ message })).error).toBeNull()

    const { data: sent } = await service.from('feedback').select('id').eq('message', message).single()
    signInAs('ann')
    await deleteFeedback(sent!.id)

    const read = async (role: Role) =>
      (await db[role].from('feedback').select('message').eq('message', message)).data ?? []
    expect(await read('visitor')).toEqual([])
    expect(await read('ann')).toEqual([])
    expect(await read('admin')).toHaveLength(1)

    signInAs('admin')
    await deleteFeedback(sent!.id)
    expect(await read('admin')).toEqual([])
  })
})

describe('profiles', () => {
  it('a player cannot become an admin', async () => {
    const { error } = await db.ann.from('profiles').update({ is_admin: true }).eq('id', userId.ann)

    const { data } = await service.from('profiles').select('is_admin').eq('id', userId.ann).single()
    // If the rule is ever broken, don't leave a player as an admin for the tests that follow
    await service.from('profiles').update({ is_admin: false }).eq('id', userId.ann)
    expect(error?.code).toBe('42501')
    expect(data).toEqual({ is_admin: false })
  })

  it('a player can rename themselves but nobody else', async () => {
    await db.ann.from('profiles').update({ display_name: 'Ann' }).eq('id', userId.ann)
    await db.ann.from('profiles').update({ display_name: 'Ann' }).eq('id', userId.bob)

    const nameOf = async (id: string) =>
      (await db.visitor.from('profiles').select('display_name').eq('id', id).single()).data?.display_name
    expect(await nameOf(userId.ann)).toBe('Ann')
    expect(await nameOf(userId.bob)).not.toBe('Ann')
  })

  it('nobody can read email addresses', async () => {
    for (const role of ['visitor', 'ann', 'admin'] as Role[]) {
      expect((await db[role].from('profiles').select('email')).error?.code, role).toBe('42501')
    }
  })
})

describe('a player’s own bracket', () => {
  const scoreOf = async (id: string) =>
    (await service.from('brackets').select('score, total_correct, correct_champion, game_score_diff').eq('id', id).single()).data

  it('cannot be given a score', async () => {
    const cheat = { score: 99, total_correct: 24, correct_champion: true, game_score_diff: 0 }
    signInAs('ann')
    const { bracket } = await createBracket(tournament.id, 'Mine')
    await db.ann.from('brackets').update(cheat).eq('id', bracket!.id)
    const { data: added } = await db.ann
      .from('brackets')
      .insert({ user_id: userId.ann, tournament_id: tournament.id, name: 'Second', ...cheat })
      .select('id').single()

    const none = { score: 0, total_correct: 0, correct_champion: null, game_score_diff: null }
    expect(await scoreOf(bracket!.id)).toEqual(none)
    expect(await scoreOf(added!.id)).toEqual(none)
  })

  it('cannot be moved into another tournament', async () => {
    signInAs('ann')
    const { bracket } = await createBracket(tournament.id, 'Mine')
    const { data: other } = await service.from('tournaments').select('id').neq('id', tournament.id).limit(1).single()

    await db.ann.from('brackets').update({ tournament_id: other!.id }).eq('id', bracket!.id)

    const { data } = await service.from('brackets').select('tournament_id').eq('id', bracket!.id).single()
    expect(data).toEqual({ tournament_id: tournament.id })
  })

  it('cannot change its final score prediction once results are in', async () => {
    signInAs('ann')
    const { bracket } = await saveBracket({
      tournamentId: tournament.id, bracketId: null, isPublic: true, bracketName: 'Mine',
      picks: [], finalWinnerGames: 4, finalLoserGames: 2,
    })
    signInAs('admin')
    await saveResult(tournament.id, 0, 0, 9, 24)

    // Naming a tournament that hasn't started must not get around the lock
    const { data: open } = await service.from('tournaments').select('id').eq('state', 'Ohio').single()
    await db.ann.from('brackets').update({ final_loser_games: 0 }).eq('id', bracket!.id)
    await db.ann.from('brackets').update({ final_loser_games: 0, tournament_id: open!.id }).eq('id', bracket!.id)

    const { data } = await service.from('brackets').select('final_loser_games').eq('id', bracket!.id).single()
    expect(data).toEqual({ final_loser_games: 2 })
  })

  // The leaderboard's last tiebreaker is who entered first
  it('cannot be backdated', async () => {
    const created_at = '2000-01-01T00:00:00Z'
    signInAs('ann')
    const { bracket } = await createBracket(tournament.id, 'Mine')
    await db.ann.from('brackets').update({ created_at }).eq('id', bracket!.id)
    await db.ann.from('brackets').insert({ user_id: userId.ann, tournament_id: tournament.id, name: 'Second', created_at })

    const { data } = await service.from('brackets').select('created_at').eq('tournament_id', tournament.id)
    expect(data).toHaveLength(2)
    for (const row of data!) expect(new Date(row.created_at).getFullYear()).toBeGreaterThan(2000)
  })

  it('cannot have its picks marked as correct', async () => {
    signInAs('ann')
    const { bracket } = await createBracket(tournament.id, 'Mine')
    const pick = { bracket_id: bracket!.id, round: 0, match_position: 0, winner_seed: 9, is_correct: true }
    await db.ann.from('picks').insert(pick)
    const isCorrect = async () =>
      (await service.from('picks').select('is_correct').eq('bracket_id', bracket!.id)).data
    expect(await isCorrect()).toEqual([{ is_correct: null }])

    await db.ann.from('picks').update({ is_correct: true }).eq('bracket_id', bracket!.id)
    expect(await isCorrect()).toEqual([{ is_correct: null }])
  })
})
