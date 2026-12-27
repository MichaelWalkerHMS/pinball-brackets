import { describe, it, expect } from 'vitest'
import { getSeason } from '@/lib/season'

describe('getSeason', () => {
  it('names a season after the year its January championships are played in', () => {
    expect(getSeason('2027-01-16T14:00:00Z')).toBe(2027)
  })

  it('counts the run-up in late December as the next season', () => {
    expect(getSeason('2026-12-27T12:00:00Z')).toBe(2027)
  })

  it('rolls over on July 1', () => {
    expect(getSeason('2027-06-30T23:59:59Z')).toBe(2027)
    expect(getSeason('2027-07-01T00:00:00Z')).toBe(2028)
  })
})
