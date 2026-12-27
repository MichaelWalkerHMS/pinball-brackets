import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import Match from '@/components/bracket/Match'
import { mockPlayerMap } from '../../../fixtures'

const props = {
  round: 0,
  position: 0,
  topSeed: 9,
  bottomSeed: 24,
  winnerSeed: null,
  playerMap: mockPlayerMap,
  onPick: vi.fn(),
  isLocked: false,
  isLoggedIn: true,
}

describe('Match', () => {
  it('shows TBD for a player who is not decided yet', () => {
    render(<Match {...props} topSeed={null} />)
    expect(screen.getByText('TBD')).toBeInTheDocument()
    expect(screen.getByText('Player 24')).toBeInTheDocument()
  })

  it.each([
    [[1, 2, 3], []],
    [[9], ['Player 9']],
    [[9, 24], ['Player 9', 'Player 24']],
  ])('when seeds %j change, warns about %j', (affectedSeeds, warned) => {
    render(<Match {...props} affectedSeeds={affectedSeeds} />)
    const marked = screen.queryAllByTitle('Seeding changed').map((icon) => icon.nextSibling?.textContent)
    expect(marked).toEqual(warned)
  })
})
