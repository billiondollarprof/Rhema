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
    },
    {
      kind: 'take_home_drugs',
      item: 'Take Home Drugs',
      count: (found.prescriptions ?? []).length,
      amount: sumOfOrders(found.prescriptions ?? []),
    },
    {
      kind: 'lab_tests',
      item: 'Laboratory tests',
      count: (found.labs ?? []).length,
      amount: sumOfOrders(found.labs ?? []),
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
    }))
}
