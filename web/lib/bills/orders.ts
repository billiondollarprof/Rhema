/*
 * lib/bills/orders.ts: the prescriptions and lab requests behind a bill of a
 * stay: which have something with no price, and what cancelling leaves to pay.
 *
 * Why: request 368 (2026-12-24). A doctor may leave a price out. A bill that
 * covers the order closes all of it, so a sum of only the priced part would
 * let the rest go without anybody asking for it.
 *
 * Never: guess a price. What could not be read counts as having none.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Statement } from './bills'

const NOT_READ = ['some of it']

// ===== 1. The stay, with the names that have no price on each unpaid order =====
export async function withUnpriced(client: SupabaseClient, stay: Statement): Promise<Statement> {
  const rx = (stay.prescriptions ?? []).filter((one) => !one.paid).map((one) => one.id)
  const labs = (stay.labs ?? []).filter((one) => !one.paid).map((one) => one.id)
  const [items, tests] = await Promise.all([
    rx.length
      ? client
          .from('prescription_items')
          .select('prescription_id, drug, strength, price')
          .in('prescription_id', rx)
      : null,
    labs.length ? client.from('lab_requests').select('id, tests, prices').in('id', labs) : null,
  ])
  const drugsOf = (id: number) => {
    const mine = (items?.data ?? []).filter((item) => item.prescription_id === id)
    if (!mine.length) return NOT_READ
    return mine
      .filter((item) => item.price == null)
      .map((item) => [item.drug, item.strength].filter(Boolean).join(' '))
  }
  const testsOf = (id: number) => {
    const mine = (tests?.data ?? []).find((one) => one.id === id)
    if (!mine) return NOT_READ
    return (mine.tests as string[]).filter((test) => mine.prices?.[test] == null)
  }
  return {
    ...stay,
    prescriptions: stay.prescriptions?.map((one) =>
      one.paid ? one : { ...one, unpriced: drugsOf(one.id) },
    ),
    labs: stay.labs?.map((one) => (one.paid ? one : { ...one, unpriced: testsOf(one.id) })),
  }
}

// ===== 2. What the patient still has to pay once a bill is cancelled =====
// The rest of the stay, or their other unpaid bills. null: not known, so the
// screen shows only the amount being cancelled. An order on this bill that was
// already paid by itself leaves the stay's sums with the bill, which the
// database's answer does not count yet: not known either.
export async function leftIfCancelled(
  client: SupabaseClient,
  bill: { id: number; admission_id?: number | null },
): Promise<number | null> {
  const [left, clear] = await Promise.all([
    client.rpc('left_if_cancelled', { bill: bill.id }),
    bill.admission_id ? nothingPaidApart(client, bill.id) : true,
  ])
  return left.error || left.data === null || !clear ? null : Number(left.data)
}

async function nothingPaidApart(client: SupabaseClient, billId: number): Promise<boolean> {
  const { data } = await client
    .from('bills')
    .select('covers_prescriptions, covers_labs')
    .eq('id', billId)
    .maybeSingle()
  if (!data) return false
  const unpaid = async (table: 'prescriptions' | 'lab_requests', ids: number[] | null) => {
    if (!ids?.length) return true
    const { data: found } = await client.from(table).select('id, payment_id').in('id', ids)
    return found?.length === ids.length && found.every((one) => one.payment_id === null)
  }
  const both = await Promise.all([
    unpaid('prescriptions', data.covers_prescriptions),
    unpaid('lab_requests', data.covers_labs),
  ])
  return both.every(Boolean)
}
