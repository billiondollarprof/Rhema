/*
 * lib/payments/closed.ts: why a payment can no longer be taken, in words
 * (requests 363 and 364).
 *
 * Why: two people can have Take payment open for the same patient. The one who
 * comes second must be told, or both take the money.
 *
 * Never: guess. When the reason could not be read, the answer is null.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { EXPIRED_WORDS } from './expiry'

export const ALREADY_PAID = 'This was already paid. Nothing was recorded a second time.'
// This desk tried to pay it and never heard back.
export const NOW_PAID =
  'This is now paid. It may be your own payment: check the payments before you give money back.'
// A doctor's price is taken as it is (request 365). The screen fills it in, so this
// shows only when it changed while the form was open.
export const PRICE_SET =
  'A price here is set, so it is taken as it is. Cancel and tap Take payment again to see it.'
export const ORDER_CANCELLED = 'This was cancelled. There is nothing to pay.'

// A lab request or a prescription that left the list of what to pay for.
export async function whyOrderClosed(
  client: SupabaseClient,
  table: 'lab_requests' | 'prescriptions',
  id: number,
): Promise<string | null> {
  const { data } = await client
    .from(table)
    .select('status, payment_id, expired_at')
    .eq('id', id)
    .maybeSingle()
  if (!data) return null
  if (data.payment_id) return ALREADY_PAID
  if (data.expired_at) return EXPIRED_WORDS
  if (data.status === 'voided') return ORDER_CANCELLED
  return null
}

// The answers that mean there is nothing left to pay here.
export const isClosed = (answer: string | null) =>
  answer === ALREADY_PAID || answer === EXPIRED_WORDS
