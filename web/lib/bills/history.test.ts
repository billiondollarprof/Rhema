/*
 * lib/bills/history.test.ts: each amount goes with the person who set it.
 */
import { describe, expect, it } from 'vitest'
import { billHistory } from './history'

const bill = {
  created_at: '2026-12-27T09:00:00Z',
  maker: { full_name: 'Dr Emeka Obi' },
  discount: 1500,
  lines: [{ id: 1, kind: 'dressing' as const, item: 'Wound dressing', amount: 20000 }],
}
const edit = (id: number, name: string, amounts: number[], discount: number) => ({
  id,
  edited_at: `2026-12-27T1${id}:00:00Z`,
  editor: { full_name: name },
  lines_before: amounts.map((amount) => ({ amount })),
  discount_before: discount,
})

describe('billHistory', () => {
  it('has only its maker when nothing changed', () => {
    expect(billHistory({ ...bill, edits: [] }).map((one) => [one.words, one.amount])).toEqual([
      ['Prepared by', 18500],
    ])
  })

  it('gives each person the amount they set, the oldest first', () => {
    // The newest change first, as the app keeps them.
    const edits = [edit(2, 'Dr Emeka Obi', [18000], 1000), edit(1, 'Ada Admin', [5000, 10000], 0)]
    expect(billHistory({ ...bill, edits }).map((one) => [one.words, one.name, one.amount])).toEqual(
      [
        ['Prepared by', 'Dr Emeka Obi', 15000],
        ['Updated by', 'Ada Admin', 17000],
        ['Updated by', 'Dr Emeka Obi', 18500],
      ],
    )
  })
})
