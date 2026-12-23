/*
 * lib/bills/discount.test.ts: the discount sums (request 356, 2026-12-21).
 * Anthony: "make sure the calculation is always correct." The database does
 * the real adding up; these check what the screen shows beside the box.
 */
import { describe, expect, it } from 'vitest'
import { billDue, billTotal, discountPercent } from './bills'

const lines = [
  { id: 1, kind: 'dressing', item: 'Wound dressing', amount: 5000 },
  { id: 2, kind: 'bed', item: 'Bed fee, 2 days', amount: 10000 },
]

describe('discount sums', () => {
  it('adds the lines, then takes the discount off', () => {
    const bill = { lines, discount: 1500 } as Parameters<typeof billDue>[0]
    expect(billTotal(bill)).toBe(15000)
    expect(billDue(bill)).toBe(13500)
  })

  it('shows the share of the total with one decimal', () => {
    expect(discountPercent(1500, 15000)).toBe(10)
    expect(discountPercent(5000, 45000)).toBe(11.1)
    expect(discountPercent(2000, 45000)).toBe(4.4)
    expect(discountPercent(14999, 15000)).toBe(100)
  })

  it('is 0 with no discount or no total', () => {
    expect(discountPercent(0, 15000)).toBe(0)
    expect(discountPercent(500, 0)).toBe(0)
    expect(billDue({ lines, discount: 0 } as Parameters<typeof billDue>[0])).toBe(15000)
  })
})
