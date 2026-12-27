/*
 * components/orders/bill/lines.ts: the lines of a bill being written: an
 * empty one, and those worked out from the patient's stay.
 *
 * Why: moved out of BillForm.tsx (request 363, 2026-12-23).
 * Never: work out a total here. The database adds the lines up.
 */
import { sumOf, type BillKind, type Statement } from '@/lib/bills/bills'
import type { Line } from './AutoLine'

// Every line has a number of its own, so the screen never mixes two up.
let nextKey = 1
export const newKey = () => nextKey++
export const emptyLine = (): Line => ({ key: newKey(), kind: '', item: '', amount: '' })

// Something on an order has no price: no sum, so the line waits for whoever
// prepares the bill to type the whole amount (request 368).
const sumOfOrders = (orders: { amount: number | null; unpriced?: string[] }[]) =>
  orders.some((one) => one.unpriced?.length) ? 0 : sumOf(orders.map((one) => one.amount))

// What the stay already holds: medicines given, drugs to take home, tests.
export function stayLines(found: Statement): Line[] {
  return [
    {
      kind: 'medicines_given',
      item: 'Medicines given',
      count: (found.medicines ?? []).length,
      amount: sumOf((found.medicines ?? []).map((one) => one.amount)),
      from: (found.medicines ?? []).map((one) => [one.id, one.doses, one.amount]),
    },
    {
      kind: 'take_home_drugs',
      item: 'Take Home Drugs',
      count: (found.prescriptions ?? []).length,
      amount: sumOfOrders(found.prescriptions ?? []),
      from: (found.prescriptions ?? []).map((one) => [one.id, one.paid, one.amount]),
    },
    {
      kind: 'lab_tests',
      item: 'Laboratory tests',
      count: (found.labs ?? []).length,
      amount: sumOfOrders(found.labs ?? []),
      from: (found.labs ?? []).map((one) => [one.id, one.paid, one.amount]),
    },
  ]
    .filter((one) => one.count > 0)
    .map((one) => ({
      key: newKey(),
      kind: one.kind as BillKind,
      item: one.item,
      amount: one.amount > 0 ? String(one.amount) : '',
      auto: true,
      on: one.amount > 0,
      from: JSON.stringify(one.from),
    }))
}

// The bill's lines against the patient's stay as it is now. A draft put back
// may hold older lines of the stay (request 370): an amount from before the
// last prescription, or a stay that has ended. Left alone, the balance to pay
// came out wrong, or the same drugs were asked for twice.
export function withStay(lines: Line[], found: Statement): Line[] {
  const own = lines.filter((line) => !line.auto)
  if (!found.admitted) return own.length ? own : [emptyLine()]
  const worked = stayLines(found).map((now) => {
    const kept = lines.find((line) => line.auto && line.kind === now.kind)
    if (!kept) return now
    // Nothing changed: what the doctor typed and ticked stays.
    if (kept.from === now.from) return kept
    // Something changed: the new amount, left off if the doctor left it off.
    return { ...now, on: kept.amount && !kept.on ? false : now.on }
  })
  return [...worked, ...own]
}
