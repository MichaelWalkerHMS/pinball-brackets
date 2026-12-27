import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Home from '@/app/page'
import LastYearPage from '@/app/last-year/page'
import { mockTournament } from '../../fixtures/tournaments'

const db = vi.hoisted(() => ({
  user: null as { id: string } | null,
  tournaments: [] as unknown[],
  brackets: [] as unknown[],
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: db.user } }) },
    from: (table: string) => {
      const rows =
        table === 'tournaments' ? db.tournaments : table === 'brackets' ? db.brackets : []
      const response = { data: rows, error: null, count: 0 }
      // Every filter returns the same chain; awaiting it gives the rows
      const query: Record<string, unknown> = {
        then: (resolve: (value: typeof response) => void) => resolve(response),
      }
      for (const method of ['select', 'order', 'eq', 'in']) query[method] = () => query
      return query
    },
  }),
}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`)
  },
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/components/ResponsiveHeader', () => ({ default: () => null }))
vi.mock('@/components/SiteLogo', () => ({ default: () => null }))
vi.mock('@/components/auth/AuthModal', () => ({ default: () => null }))

// Imported last season: played in January 2026 but saved with year 2025
const lastYear = {
  ...mockTournament,
  id: 'last',
  name: 'Ohio 2026 Open',
  state: 'Ohio',
  year: 2025,
  start_date: '2026-01-17T14:00:00Z',
}
const thisYear = {
  ...mockTournament,
  id: 'this',
  name: 'Michigan 2027 Open',
  state: 'Michigan',
  year: 2027,
  start_date: '2027-01-16T14:00:00Z',
}

function bracketFor(tournament: typeof lastYear, name: string) {
  return {
    id: `bracket-${tournament.id}`,
    name,
    tournament_id: tournament.id,
    is_public: true,
    score: 0,
    final_winner_games: null,
    tournaments: tournament,
  }
}

const lastYearLink = () => screen.queryByRole('link', { name: "See last year's brackets" })

describe('season pages in December 2026', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-27T12:00:00Z'), toFake: ['Date'] })
    db.user = { id: 'user-1' }
    db.tournaments = [lastYear, thisYear]
    db.brackets = [bracketFor(lastYear, 'Old pick'), bracketFor(thisYear, 'New pick')]
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows only this season on the dashboard, with a link to last year', async () => {
    render(await Home())

    expect(screen.getByText('New pick')).toBeInTheDocument()
    expect(screen.queryByText('Old pick')).not.toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Michigan' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Ohio' })).not.toBeInTheDocument()
    expect(lastYearLink()).toHaveAttribute('href', '/last-year')
  })

  it('says the season is not up yet when only last year exists', async () => {
    db.tournaments = [lastYear]
    db.brackets = [bracketFor(lastYear, 'Old pick')]
    render(await Home())

    expect(screen.getByText(/2027 championships aren't up yet/)).toBeInTheDocument()
    expect(screen.queryByText(/Use the form below/)).not.toBeInTheDocument()
    expect(lastYearLink()).toBeInTheDocument()
  })

  it('shows logged-out visitors only this season and no link to last year', async () => {
    db.user = null
    render(await Home())

    expect(screen.getByRole('option', { name: 'Michigan' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Ohio' })).not.toBeInTheDocument()
    expect(lastYearLink()).not.toBeInTheDocument()
  })

  it("lists only last season's brackets and leaderboards on /last-year", async () => {
    render(await LastYearPage())

    expect(screen.getByRole('heading', { name: '2026 Championships' })).toBeInTheDocument()
    expect(screen.getByText('Old pick')).toBeInTheDocument()
    expect(screen.queryByText('New pick')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ohio 2026 Open' })).toHaveAttribute(
      'href',
      '/tournament/last'
    )
    expect(screen.queryByRole('link', { name: 'Michigan 2027 Open' })).not.toBeInTheDocument()
  })

  it('sends logged-out visitors from /last-year to log in', async () => {
    db.user = null
    await expect(LastYearPage()).rejects.toThrow('redirect:/login')
  })
})
