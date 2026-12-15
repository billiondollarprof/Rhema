// Tests for the due date sum and the vaccine visit states (requests 323 to 325).
// The due date must match the database's sum (private.set_due_date), and the
// database test 087 checks 7 months, 2 weeks and 3 days gives 50 days.
import { describe, expect, it } from 'vitest'
import { daysBetween, daysGone, dueFromGone, dueWords, isYoungChild, nextVisit } from './births'

describe('dueFromGone', () => {
  it('7 months, 2 weeks and 3 days leaves 50 days, as the database says', () => {
    expect(dueFromGone('2026-12-15', 7, 2, 3)).toBe('2027-02-03')
    expect(daysBetween('2026-12-15', '2027-02-03')).toBe(50)
  })
  it('months only works', () => {
    // 6 months is 183 days gone, so 97 days left.
    expect(daysBetween('2026-12-15', dueFromGone('2026-12-15', 6, 0, 0)!)).toBe(97)
  })
  it('refuses under a week and over 300 days, as the database does', () => {
    expect(dueFromGone('2026-12-15', 0, 0, 6)).toBeNull()
    expect(daysGone(0, 1, 0)).toBe(7)
    expect(daysGone(9, 4, 6)).toBeNull()
  })
})

describe('dueWords', () => {
  it('counts down, then counts the days past', () => {
    expect(dueWords(50)).toBe('Due in 50 days')
    expect(dueWords(1)).toBe('Due tomorrow')
    expect(dueWords(0)).toBe('Due today')
    expect(dueWords(-3)).toBe('3 days past the due date')
  })
})

describe('nextVisit', () => {
  const visit = (key: string, due: string, given = false) => ({
    visit_key: key,
    title: key,
    vaccines: ['A'],
    due_on: due,
    vaccination_id: given ? 1 : null,
    given: given ? ['A'] : null,
    given_on: given ? due : null,
  })
  it('is the first visit not given', () => {
    const visits = [visit('birth', '2026-12-01', true), visit('weeks_6', '2027-01-12')]
    expect(nextVisit(visits, '2026-12-15')).toEqual({ visit: visits[1], state: 'later' })
  })
  it('is due from the day, and late after 7 days', () => {
    const visits = [visit('weeks_6', '2026-12-10')]
    expect(nextVisit(visits, '2026-12-15')?.state).toBe('due')
    expect(nextVisit(visits, '2026-12-18')?.state).toBe('late')
  })
  it('is nothing once all are given', () => {
    expect(nextVisit([visit('birth', '2026-12-01', true)], '2026-12-15')).toBeNull()
  })
})

describe('isYoungChild', () => {
  it('is under 5 years only', () => {
    expect(isYoungChild('2026-12-01', '2026-12-15')).toBe(true)
    expect(isYoungChild('2020-01-01', '2026-12-15')).toBe(false)
    expect(isYoungChild(null, '2026-12-15')).toBe(false)
  })
})
