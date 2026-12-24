// serverTime.test.ts: today is the hospital's today, also after midnight (366).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { hospitalToday } from './serverTime'

afterEach(() => vi.useRealTimers())

const at = (moment: string) => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(moment))
}

describe('hospitalToday', () => {
  it('is the new day from 00:00 in Nigeria, not from 01:00', () => {
    at('2026-12-23T22:59:00Z') // 23:59 in Lagos
    expect(hospitalToday()).toBe('2026-12-23')
    at('2026-12-23T23:00:00Z') // 00:00 in Lagos
    expect(hospitalToday()).toBe('2026-12-24')
  })
  it('counts days forward and back, over a month and a year', () => {
    at('2026-12-30T23:30:00Z')
    expect(hospitalToday(7)).toBe('2027-01-07')
    expect(hospitalToday(-31)).toBe('2026-11-30')
  })
})
