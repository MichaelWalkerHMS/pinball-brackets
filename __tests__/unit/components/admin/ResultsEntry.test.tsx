import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ResultsEntry from '@/app/admin/tournament/[id]/ResultsEntry'
import { saveResult, deleteResult } from '@/app/admin/tournament/[id]/actions'
import { ROUNDS } from '@/lib/bracket/constants'
import { createPartialResults } from '../../../fixtures/results'
import { mockPlayers } from '../../../fixtures/players'
import { mockTournament } from '../../../fixtures/tournaments'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}))

vi.mock('@/app/admin/tournament/[id]/actions', () => ({
  saveResult: vi.fn(),
  deleteResult: vi.fn(),
  clearDownstreamResults: vi.fn(),
  clearAllResults: vi.fn(),
}))

// Every earlier match is 4-2 and the final is 4-3, so a score carried over
// from another round is distinguishable from the real one.
function renderResults(throughRound: number = ROUNDS.FINALS) {
  render(
    <ResultsEntry
      tournament={mockTournament}
      players={mockPlayers}
      results={createPartialResults(mockTournament.id, throughRound)}
    />
  )
  return userEvent.setup()
}

const openRound = (user: ReturnType<typeof userEvent.setup>, name: RegExp) =>
  user.click(screen.getByRole('button', { name }))

const winnerBox = () => screen.getByPlaceholderText('W')
const loserBox = () => screen.getByPlaceholderText('L')

describe('ResultsEntry final score', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(saveResult).mockResolvedValue({ success: true })
    vi.mocked(deleteResult).mockResolvedValue({ success: true })
  })

  it('shows the saved final score after viewing another round', async () => {
    const user = renderResults()

    await openRound(user, /^Finals/)

    expect(winnerBox()).toHaveValue(4)
    expect(loserBox()).toHaveValue(3)
  })

  it('does not save when a score box is left without changes', async () => {
    const user = renderResults()
    await openRound(user, /^Finals/)

    await user.click(loserBox())
    await user.tab()

    expect(saveResult).not.toHaveBeenCalled()
  })

  it('saves an edited final score', async () => {
    const user = renderResults()
    await openRound(user, /^Finals/)

    await user.clear(loserBox())
    await user.type(loserBox(), '1')
    await user.tab()

    expect(saveResult).toHaveBeenCalledExactlyOnceWith(
      mockTournament.id, ROUNDS.FINALS, 0, 1, 2, 4, 1
    )
    expect(loserBox()).toHaveValue(1)
  })

  it('starts a new final with blank boxes and saves once both are filled', async () => {
    const user = renderResults(ROUNDS.SEMIS)
    await openRound(user, /^Finals/)

    await user.click(screen.getByRole('button', { name: /Player 1$/ }))
    expect(saveResult).toHaveBeenLastCalledWith(
      mockTournament.id, ROUNDS.FINALS, 0, 1, 2, undefined, undefined
    )
    expect(winnerBox()).toHaveValue(null)
    expect(loserBox()).toHaveValue(null)

    await user.type(winnerBox(), '4')
    await user.tab()
    expect(saveResult).toHaveBeenCalledTimes(1)

    await user.keyboard('3')
    await user.tab()
    expect(saveResult).toHaveBeenLastCalledWith(
      mockTournament.id, ROUNDS.FINALS, 0, 1, 2, 4, 3
    )
  })

  it.each([
    ['blank winner', winnerBox, '{Backspace}'],
    ['blank loser', loserBox, '{Backspace}'],
    ['zero winner', winnerBox, '{Backspace}0'],
    ['too-high winner', winnerBox, '{Backspace}5'],
    ['too-high loser', loserBox, '{Backspace}4'],
  ])('restores the saved score instead of saving a %s', async (_, box, keys) => {
    const user = renderResults()
    await openRound(user, /^Finals/)

    await user.click(box())
    await user.keyboard(keys)
    await user.click(document.body)

    expect(saveResult).not.toHaveBeenCalled()
    expect(winnerBox()).toHaveValue(4)
    expect(loserBox()).toHaveValue(3)
  })

  it('keeps a half-typed score when the admin switches windows', async () => {
    const user = renderResults()
    await openRound(user, /^Finals/)

    await user.clear(loserBox())
    // The browser fires blur on a window switch, but the box stays active
    fireEvent.blur(loserBox())

    expect(loserBox()).toHaveValue(null)
    expect(saveResult).not.toHaveBeenCalled()
  })

  it('keeps the saved score when a winner is picked with a box left blank', async () => {
    const user = renderResults()
    await openRound(user, /^Finals/)

    await user.clear(loserBox())
    await user.click(screen.getByRole('button', { name: /Player 2$/ }))

    expect(saveResult).toHaveBeenCalledExactlyOnceWith(
      mockTournament.id, ROUNDS.FINALS, 0, 2, 1, 4, 3
    )
    expect(loserBox()).toHaveValue(3)
  })

  it('resets the boxes when the saved result changes underneath them', async () => {
    const user = renderResults()
    await openRound(user, /^Finals/)

    await user.click(screen.getByTitle('Clear result'))
    await user.click(screen.getByRole('button', { name: /Player 2$/ }))

    expect(saveResult).toHaveBeenLastCalledWith(
      mockTournament.id, ROUNDS.FINALS, 0, 2, 1, undefined, undefined
    )
    expect(winnerBox()).toHaveValue(null)
    expect(loserBox()).toHaveValue(null)
  })
})
