/*
 * lib/bills/history.ts: each amount a bill has had, and who set it.
 *
 * Why: Anthony, 2026-12-27 (request 372): when an admin updates a bill a
 * doctor prepared, "it shows who prepared the [bill] and how much and then the
 * admin that updated it".
 *
 * How: a change keeps what the bill said before it. So the amount somebody
 * set is what the next change found, and the last amount is the bill's now.
 *
 * Never: work out who did it. The database keeps that.
 */
import { billDue, type Bill } from './bills'

export type BillStep = {
  words: 'Prepared by' | 'Updated by'
  name: string
  at: string
  amount: number
}

// The oldest first: who prepared it, then each change.
export function billHistory(
  bill: Pick<Bill, 'lines' | 'discount' | 'created_at' | 'maker' | 'edits'>,
): BillStep[] {
  const changes = [...bill.edits].reverse()
  const foundBy = (at: number) => {
    const next = changes[at]
    if (!next) return billDue(bill)
    const total = next.lines_before.reduce((sum, line) => sum + Number(line.amount), 0)
    return total - Number(next.discount_before)
  }
  return [
    {
      words: 'Prepared by',
      name: bill.maker?.full_name ?? 'staff',
      at: bill.created_at,
      amount: foundBy(0),
    },
    ...changes.map((change, index) => ({
      words: 'Updated by' as const,
      name: change.editor?.full_name ?? 'staff',
      at: change.edited_at,
      amount: foundBy(index + 1),
    })),
  ]
}
