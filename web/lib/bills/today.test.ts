/*
 * today.test.ts: the sums of today on the bill screen (request 370).
 */
import { describe, expect, it } from 'vitest'
import { todaySums, type TodayThing } from './today'

const thing = (amount: number | null, left: number | null): TodayThing => ({
  kind: 'drugs',
  id: 1,
  words: 'made up',
  amount,
  left,
  unpriced: amount === null ? ['made up'] : [],
})

describe('todaySums', () => {
  it('is nothing for a day with nothing', () => {
    expect(todaySums([])).toEqual({ total: 0, paid: 0 })
  })
  it('counts what is paid, not paid and paid in part', () => {
    expect(todaySums([thing(3000, 0), thing(1000, 1000), thing(7500, 5000)])).toEqual({
      total: 11500,
      paid: 5500,
    })
  })
  it('leaves out what has no price', () => {
    expect(todaySums([thing(null, null), thing(200, 0)])).toEqual({ total: 200, paid: 200 })
  })
})
