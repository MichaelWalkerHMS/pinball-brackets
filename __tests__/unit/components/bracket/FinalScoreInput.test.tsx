import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import FinalScoreInput from '@/components/bracket/FinalScoreInput'

function setUp(props: { isLocked?: boolean; isLoggedIn?: boolean } = {}) {
  const onScoreChange = vi.fn()
  render(
    <FinalScoreInput
      championName="Player 1"
      runnerUpName="Player 2"
      winnerGames={null}
      loserGames={null}
      onScoreChange={onScoreChange}
      isLocked={false}
      isLoggedIn
      {...props}
    />
  )
  return onScoreChange
}

describe('FinalScoreInput', () => {
  it.each([0, 1, 2, 3])('reports 4-%i when it is clicked', async (loserGames) => {
    const onScoreChange = setUp()
    await userEvent.click(screen.getByRole('button', { name: `4-${loserGames}` }))
    expect(onScoreChange).toHaveBeenCalledWith(4, loserGames)
  })

  it.each([{ isLocked: true }, { isLoggedIn: false }])('cannot be changed with %o', async (props) => {
    const onScoreChange = setUp(props)
    const button = screen.getByRole('button', { name: '4-0' })
    expect(button).toBeDisabled()
    await userEvent.click(button)
    expect(onScoreChange).not.toHaveBeenCalled()
  })
})
