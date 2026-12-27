import { use, useState } from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import ResultsEntry from '@/app/admin/tournament/[id]/ResultsEntry'
import { saveResult } from '@/app/admin/tournament/[id]/actions'
import { ROUNDS } from '@/lib/bracket/constants'
import type { Result } from '@/lib/types'
import { server } from '../../../mocks/server'
import { createPartialResults } from '../../../fixtures/results'
import { mockPlayers } from '../../../fixtures/players'
import { mockTournament } from '../../../fixtures/tournaments'

const refresh = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

vi.mock('@/app/admin/tournament/[id]/actions', () => ({
  saveResult: vi.fn(),
  deleteResult: vi.fn(),
  clearDownstreamResults: vi.fn(),
  clearAllResults: vi.fn(),
}))

const syncedResults = createPartialResults(mockTournament.id, ROUNDS.FINALS) // final is 4-3
const tournament = { ...mockTournament, matchplay_id: '12345' }
const page = (results: Result[]) => (
  <ResultsEntry tournament={tournament} players={mockPlayers} results={results} />
)

function mockSync(response: Record<string, unknown>) {
  server.use(http.post('*/api/matchplay/results', () => HttpResponse.json(response)))
}

// Opens Finals and syncs, with router.refresh() delivering the synced results as new props
async function syncOnFinals(before: Result[]) {
  const user = userEvent.setup()
  const { rerender } = render(page(before))
  refresh.mockImplementation(() => rerender(page(syncedResults)))

  await user.click(screen.getByRole('button', { name: /^Finals/ }))
  await user.click(screen.getByRole('button', { name: /Sync from Match Play/ }))
  await screen.findByText(/^Imported/)
  return user
}

describe('ResultsEntry Match Play sync', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it.each([
    ['no final was saved', syncedResults.filter((r) => r.round !== ROUNDS.FINALS)],
    [
      'an older score was saved',
      syncedResults.map((r) => (r.round === ROUNDS.FINALS ? { ...r, loser_games: 1 } : r)),
    ],
  ])('shows the synced final score when %s', async (_, before) => {
    mockSync({ success: true, imported: 1, skipped: 0, byRound: { Finals: 1 } })
    const user = await syncOnFinals(before)

    expect(screen.getByPlaceholderText('W')).toHaveValue(4)
    expect(screen.getByPlaceholderText('L')).toHaveValue(3)

    await user.click(screen.getByPlaceholderText('L'))
    await user.click(document.body)
    expect(saveResult).not.toHaveBeenCalled()
  })

  it('drops an unsaved number even when the synced score matches the saved one', async () => {
    mockSync({ success: true, imported: 1, skipped: 0, byRound: { Finals: 1 } })
    const user = userEvent.setup()
    render(page(syncedResults))
    await user.click(screen.getByRole('button', { name: /^Finals/ }))
    await user.clear(screen.getByPlaceholderText('L'))
    await user.click(screen.getByRole('button', { name: /Sync from Match Play/ }))
    await screen.findByText(/^Imported/)

    expect(screen.getByPlaceholderText('L')).toHaveValue(3)
  })

  it('locks the results until the refreshed data arrives', async () => {
    mockSync({ success: true, imported: 1, skipped: 0, byRound: { Finals: 1 } })
    let deliver!: (results: Result[]) => void
    const refreshed = new Promise<Result[]>((resolve) => (deliver = resolve))
    const oldResults = syncedResults.filter((r) => r.round !== ROUNDS.FINALS)
    // Suspends inside the refresh transition, like a real router.refresh()
    function RefreshingPage() {
      const [pending, setPending] = useState<Promise<Result[]> | null>(null)
      refresh.mockImplementation(() => setPending(refreshed))
      return page(pending ? use(pending) : oldResults)
    }
    const user = userEvent.setup()
    render(<RefreshingPage />)
    await user.click(screen.getByRole('button', { name: /^Finals/ }))
    await user.click(screen.getByRole('button', { name: /Sync from Match Play/ }))
    await screen.findByText(/^Imported/)

    const winnerButton = screen.getByRole('button', { name: /Player 2$/ })
    expect(winnerButton).toBeDisabled()

    await act(async () => deliver(syncedResults))
    expect(screen.getByRole('button', { name: /Player 2$/ })).toBeEnabled()
    expect(screen.getByPlaceholderText('L')).toHaveValue(3)
  })

  it('shows the error when only some results were saved', async () => {
    mockSync({
      success: false,
      imported: 1,
      skipped: 0,
      byRound: { Finals: 1 },
      error: 'Some results could not be saved: Semifinals match 1',
    })
    await syncOnFinals(syncedResults)

    expect(screen.getByText(/Some results could not be saved/)).toBeInTheDocument()
  })
})
