/*
 * lib/bills/today.ts: what a patient who is not admitted had and paid today,
 * for the bill screen.
 *
 * Why: request 370 (2026-12-26). The doctor sees what is already paid, so
 * nobody deducts it by hand. Today is the calendar day in Nigeria; the
 * database works it out, never this device's clock.
 *
 * Never: count something with no price as 0. Its name is said instead.
 */
import type { SupabaseClient } from '@supabase/supabase-js'

export type TodayThing = {
  kind: 'drugs' | 'lab' | 'bill' | 'payment'
  id: number
  words: string
  // null: something on it has no price yet, named in unpriced.
  amount: number | null
  left: number | null
  unpriced: string[]
}

// ===== 1. Read it. null: not allowed, or no network =====
export async function loadToday(
  client: SupabaseClient,
  patientId: number,
): Promise<TodayThing[] | null> {
  const { data, error } = await client.rpc('bill_today', { patient: patientId })
  return error || !Array.isArray(data) ? null : (data as TodayThing[])
}

// ===== 2. The sums of what has a price =====
export function todaySums(things: TodayThing[]): { total: number; paid: number } {
  let total = 0
  let left = 0
  for (const thing of things) {
    if (thing.amount === null) continue
    total += Number(thing.amount)
    left += Number(thing.left ?? thing.amount)
  }
  return { total, paid: total - left }
}
