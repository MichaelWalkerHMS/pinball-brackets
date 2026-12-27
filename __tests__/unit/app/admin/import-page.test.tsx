import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { importTournament, previewTournamentImport } from '@/app/admin/actions'
import ImportTournamentsPage from '@/app/admin/import/page'
import { buildTournamentDraft } from '@/lib/matchplay'
import { createMatchPlayTournament } from '../../../fixtures/matchplay'

vi.mock('@/app/admin/actions', () => ({
  previewTournamentImport: vi.fn(),
  importTournament: vi.fn(),
}))

const link = (id: number) => `https://app.matchplay.events/tournaments/${id}`
const named = (name: string) =>
  buildTournamentDraft({ ...createMatchPlayTournament(), name })

async function preview(text: string) {
  render(<ImportTournamentsPage />)
  fireEvent.change(screen.getByLabelText('Match Play links'), { target: { value: text } })
  await clickAndFinish('Preview')
}

async function clickAndFinish(name: string) {
  fireEvent.click(screen.getByRole('button', { name }))
  await act(() => vi.runAllTimersAsync())
}

describe('ImportTournamentsPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-27T12:00:00Z') })
    vi.mocked(importTournament).mockReset()
    vi.mocked(previewTournamentImport).mockReset().mockImplementation(async (id) => {
      if (id === '1') return named('2027 Michigan State Championship')
      if (id === '2') return named('2027 IFPA Championship')
      if (id === '3') return { status: 'exists', tournament: { id: 'old', name: 'Ohio Open' }, missingPlayers: false }
      return { status: 'problem', message: 'Tournament not found on Match Play' }
    })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('imports only new tournaments, after a missing state is chosen', async () => {
    vi.mocked(importTournament).mockResolvedValue({ status: 'created', tournamentId: 'new', warnings: [] })
    await preview([1, 2, 3, 4].map(link).join('\n'))

    expect(screen.getByRole('link', { name: /Already exists/ })).toBeInTheDocument()
    expect(screen.getByText('Tournament not found on Match Play')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Import 2 tournaments' })).toBeDisabled()

    fireEvent.change(screen.getByLabelText('State for 2027 IFPA Championship'), {
      target: { value: 'Texas' },
    })
    await clickAndFinish('Import 2 tournaments')

    expect(vi.mocked(importTournament).mock.calls).toEqual([
      ['1', 'Michigan'],
      ['2', 'Texas'],
    ])
    expect(screen.getByRole('status')).toHaveTextContent('2 imported.')
  })

  it('leaves out an unchecked tournament', async () => {
    await preview([1, 2].map(link).join('\n'))
    fireEvent.click(screen.getByLabelText('Include 2027 IFPA Championship'))

    expect(screen.getByRole('button', { name: 'Import 1 tournament' })).toBeEnabled()
  })

  it('keeps a tournament with a warning unchecked, and the warning after importing', async () => {
    vi.mocked(previewTournamentImport).mockResolvedValue(
      buildTournamentDraft({ ...createMatchPlayTournament(), status: 'started' })
    )
    vi.mocked(importTournament).mockResolvedValue({
      status: 'created',
      tournamentId: 'new',
      warnings: ['Sync results right after importing'],
    })
    await preview(link(1))
    expect(screen.queryByRole('button', { name: /^Import \d/ })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('checkbox'))
    await clickAndFinish('Import 1 tournament')

    expect(screen.getByRole('status')).toHaveTextContent('1 imported.')
    expect(screen.getByText(/Sync results right after importing/)).toBeInTheDocument()
  })

  it('warns when the pasted state and the name disagree', async () => {
    await preview(`Ohio ${link(1)}`)

    expect(screen.getByText(/You pasted Ohio, but the name says Michigan/)).toBeInTheDocument()
  })

  it('shows why the server refused', async () => {
    vi.mocked(previewTournamentImport).mockResolvedValue({ error: 'Not authenticated' })
    await preview(link(1))

    expect(screen.getByText('Not authenticated')).toBeInTheDocument()
  })

  it('keeps a failed import available to try again', async () => {
    vi.mocked(importTournament).mockRejectedValueOnce(new Error('offline'))
    await preview(link(1))
    await clickAndFinish('Import 1 tournament')

    expect(screen.getByText(/Couldn't reach the server/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Import 1 tournament' })).toBeEnabled()
  })
})
