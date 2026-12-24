/*
 * lib/prices/prices.ts: the hospital's price list (Settings part 1).
 *
 * Why: Anthony, 2026-11-16 (requests 197 and 201). The admin keeps one
 * price for the card, the consultation and each lab test. The Front Desk
 * takes that price as it is (request 365, 2026-12-23: "only someone who has
 * admin access can change price and can set price").
 *
 * Only an admin can change a price: the database function set_price checks
 * (supabase/migrations/20261116072103_price_list.sql). The screens only ask.
 *
 * Never: hold anything about a patient.
 */
import type { SupabaseClient } from '@supabase/supabase-js'

// ===== 1. Shapes =====
// drug: a drug and its strength, since 2026-11-22 (request 236).
// procedure: a line of a bill (bed fee, dressing and the rest), part 3 of 235.
export type PriceKind = 'card' | 'consultation' | 'lab_test' | 'drug' | 'procedure'
export type Price = { id: number; kind: PriceKind; item: string; amount: number }

// The names the card and consultation prices are kept under.
export const CARD_ITEM = 'Registration card'
export const CONSULTATION_ITEM = 'Consultation'

// A card fee for each kind of patient (Anthony, 2026-11-16: "individual,
// antenatal and family are different amounts... admin 3 card fees").
export const CARD_ITEMS: Record<string, string> = {
  individual: 'Card (Individual)',
  family: 'Card (Family)',
  antenatal: 'Card (Antenatal)',
}

// The card fee for this kind of patient; the single card fee set before
// 2026-11-16 still counts for an Individual.
export function cardPriceFor(prices: Price[], category: string): number | undefined {
  return (
    priceOf(prices, 'card', CARD_ITEMS[category] ?? CARD_ITEMS.individual) ??
    (category === 'individual' ? priceOf(prices, 'card', CARD_ITEM) : undefined)
  )
}

// ===== 2. Read =====
export async function loadPrices(client: SupabaseClient): Promise<Price[] | null> {
  const { data, error } = await client
    .from('price_list')
    .select('id, kind, item, amount')
    .order('kind')
    .order('item')
    .limit(2000)
  if (error || !data) return null
  return (data as { id: number; kind: PriceKind; item: string; amount: number | string }[]).map(
    (row) => ({ ...row, amount: Number(row.amount) }),
  )
}

// The price of one thing, or undefined. Lab tests match whatever the capitals.
export function priceOf(prices: Price[], kind: PriceKind, item: string): number | undefined {
  const wanted = item.trim().toLowerCase()
  return prices.find((price) => price.kind === kind && price.item.toLowerCase() === wanted)?.amount
}

// ===== 3. Set or remove (admin only; the database checks) =====
// An amount of null removes the price. Returns words to show, or null.
export async function setPrice(
  client: SupabaseClient,
  kind: PriceKind,
  item: string,
  amount: number | null,
): Promise<string | null> {
  const { error } = await client.rpc('set_price', { p_kind: kind, p_item: item, p_amount: amount })
  if (!error) return null
  if (error.code === '42501') return 'Only an admin can change prices.'
  return 'The price could not be saved. Check the internet and try again.'
}

// "7,500" and "7500.50" read as numbers; anything else reads as null.
export function readAmount(typed: string): number | null {
  const value = Number(typed.replace(/[,\s₦]/g, ''))
  if (!typed.trim() || !Number.isFinite(value) || value <= 0 || value >= 100000000) return null
  return Math.round(value * 100) / 100
}

// The amount in the box after the item changed. One the app filled in, or an
// empty box, follows the new item; one the person typed stays. Else drug B is
// sent with drug A's price, and the Front Desk cannot change it (2026-12-24).
export function amountFor(typed: string, before?: number, after?: number): string {
  const filledIn = !typed.trim() || (before !== undefined && readAmount(typed) === before)
  return filledIn ? String(after ?? '') : typed
}

// Something typed in an amount box that is not an amount (request 252):
// the box shows red. An empty box is not wrong yet.
export function amountWrong(typed: string | undefined | null): boolean {
  return Boolean(typed && typed.trim() !== '' && readAmount(typed) === null)
}

// ===== 4. Lab test prices the Laboratory proposed (request 208) =====
// A proposal waits for the admin, however long (request 365, instead of the
// 72 hours of 208).
export type PriceChange = {
  id: number
  item: string
  amount: number
  status: 'waiting' | 'approved' | 'automatic' | 'refused' | 'replaced'
  proposed_at: string
  proposer: { full_name: string } | null
}

export async function loadPriceChanges(client: SupabaseClient): Promise<PriceChange[] | null> {
  const { data, error } = await client
    .from('price_changes')
    .select(
      'id, item, amount, status, proposed_at, proposer:staff!price_changes_proposed_by_fkey(full_name)',
    )
    .eq('status', 'waiting')
    .order('proposed_at')
    .limit(500)
  if (error || !data) return null
  return (data as unknown as (PriceChange & { amount: number | string })[]).map((row) => ({
    ...row,
    amount: Number(row.amount),
  }))
}

// The proposal still waiting for one test, if any.
export function waitingPriceOf(changes: PriceChange[], item: string): PriceChange | undefined {
  const wanted = item.trim().toLowerCase()
  return changes.find((change) => change.item.toLowerCase() === wanted)
}

// The Laboratory proposes a price. Returns words to show, or null.
export async function proposePrice(
  client: SupabaseClient,
  item: string,
  amount: number,
): Promise<string | null> {
  const { error } = await client.rpc('propose_price', { p_item: item, p_amount: amount })
  if (!error) return null
  if (error.code === '23505') return 'That price was just sent. It is waiting for the admin.'
  if (error.code === '42501') return 'Only the Laboratory or an admin can change lab prices.'
  return 'The price could not be sent. Check the internet and try again.'
}

// The admin approves or refuses. Returns words to show, or null.
export async function decidePrice(
  client: SupabaseClient,
  change: number,
  approve: boolean,
): Promise<string | null> {
  const { error } = await client.rpc('decide_price', { p_change: change, p_approve: approve })
  if (!error) return null
  if (error.code === '42501') return 'Only an admin can approve prices.'
  return 'That could not be saved. Check the internet and try again.'
}

// ===== What the Front Desk is offered (request 368, 2026-12-24) =====
// The doctor may leave a price out; the Front Desk then puts it. The last
// amount used for each name, whoever used it; {} when it could not be read.
export async function loadLastPrices(
  client: SupabaseClient,
  what: 'drug' | 'lab_test',
  names: string[],
): Promise<Record<string, number>> {
  const { data, error } = await client.rpc('last_prices', { what, names })
  return error || !data ? {} : (data as Record<string, number>)
}

// The amount that fills in, and the word under it that says where it is from.
export function suggestion(
  standard: number | undefined,
  waiting: number | undefined,
  last: number | undefined,
): { price?: number; note?: string } {
  if (standard) return { price: standard, note: 'Standard price' }
  if (waiting) return { price: waiting, note: 'New price, not yet approved by the admin' }
  if (last) return { price: Number(last), note: 'Last price used' }
  return {}
}

// ===== My own prices (request 235, part 2, 2026-11-22) =====
// The doctor or matron sets the price of each drug and test. Their last
// price for each one is kept, to fill in next time ("so that particular
// consultant can use it again"). Each person reads only their own.
export type MyPrice = { kind: 'drug' | 'lab_test' | 'procedure'; item: string; amount: number }

// The name a price is kept under: the drug and its strength, or the test,
// in small letters, as the database keeps it.
export function priceKey(name: string, strength?: string | null): string {
  return [name.trim(), (strength ?? '').trim()].filter(Boolean).join(' ').toLowerCase()
}

export async function loadMyPrices(client: SupabaseClient): Promise<MyPrice[]> {
  const { data } = await client.from('my_prices').select('kind, item, amount')
  return ((data as MyPrice[] | null) ?? []).map((one) => ({ ...one, amount: Number(one.amount) }))
}

export function myPriceOf(mine: MyPrice[], kind: MyPrice['kind'], key: string): number | undefined {
  return mine.find((one) => one.kind === kind && one.item === key)?.amount
}

// ===== Standard prices, by an admin only (requests 236, 365) =====
// "Make these the standard prices?" after an admin sends: they fill in for
// everybody next time. Answers the words to show when it did not go.
export type StandardPrice = {
  kind: 'drug' | 'lab_test' | 'procedure'
  item: string
  amount: number
}

export async function makeStandardPrices(
  client: SupabaseClient,
  prices: StandardPrice[],
): Promise<string | null> {
  const { error } = await client.rpc('make_standard_prices', { prices })
  if (!error) return null
  if (error.code === '42501') return 'Only an admin sets standard prices.'
  return 'The prices could not be saved. Check the internet and try again.'
}
