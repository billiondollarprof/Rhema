/*
 * lib/debts/debts.ts: the outstanding balances (who still owes), one debt in
 * full, and "Write off the debt".
 *
 * Why: Anthony, 2026-12-02 (requests 273 and 276): a list of everybody the
 * system shows as owing, whether admitted or not; tapping a name shows what
 * was taken, what is owed, when, and what was paid; a button to write the debt
 * off (with the PIN); old debts (6 months untouched) apart, still searchable.
 * "When the person pays, their name automatically leaves that section."
 *
 * The database works everything out and checks who may
 * (supabase/migrations/20261202101207_outstanding_balances.sql). These only
 * ask, and put the answers in words.
 *
 * Never: work out money here, or decide who may see or write off.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { canDischarge, canDischargeOnCredit } from '@/lib/stay/stay'

// ===== 1. Who sees the section, and who writes off =====
// The same people who see a bill: the Front Desk, a doctor, the matron, the admin.
export const canSeeDebts = canDischarge
// Writing off is not for the Front Desk.
export const canWriteOff = canDischargeOnCredit

// ===== 2. The list =====
export type DebtRow = {
  patient_id: number
  full_name: string
  patient_number: string
  owed: number
  since: string
  state: 'admitted' | 'discharged' | 'outpatient'
  last_touched: string
}

export const STATE_WORDS: Record<DebtRow['state'], string> = {
  admitted: 'Admitted',
  discharged: 'Discharged, owing',
  outpatient: 'Outpatient',
}

// Where the plain list (no search, not the old ones) is kept in memory.
export const DEBTS_KEY = 'debts'

// null: no network, or not allowed.
export async function loadDebts(
  client: SupabaseClient,
  search: string,
  old: boolean,
): Promise<DebtRow[] | null> {
  const { data, error } = await client.rpc('outstanding_debts', {
    search: search.trim() || null,
    old,
  })
  if (error) return null
  return ((data as DebtRow[] | null) ?? []).map((row) => ({ ...row, owed: Number(row.owed) }))
}

// ===== 3. One debt in full =====
export type DebtItem = {
  kind: 'bill' | 'prescription' | 'lab'
  id: number
  at: string
  words: string
  amount: number
  status?: string
}
export type DebtPayment = { at: string; amount: number; purpose: string; mode: string }
export type DebtDetail = {
  patient_id: number
  full_name: string
  patient_number: string
  phone: string | null
  owed: number
  since?: string
  state: DebtRow['state'] | 'none'
  items: DebtItem[]
  payments: DebtPayment[]
}

export const KIND_WORDS: Record<DebtItem['kind'], string> = {
  bill: 'Bill',
  prescription: 'Drugs',
  lab: 'Lab tests',
}

export async function loadDebt(
  client: SupabaseClient,
  patientId: number,
): Promise<DebtDetail | null> {
  const { data, error } = await client.rpc('debt_detail', { patient: patientId })
  if (error || !data) return null
  return data as DebtDetail
}

// ===== 4. Write off the debt =====
// The reasons to pick from (Anthony: pick, never type); Other is typed.
export const WRITE_OFF_REASONS = [
  'The patient cannot pay',
  'The hospital forgives it',
  'A wrong charge',
  'The patient has passed away',
]

export type WriteOffAnswer = { done: true } | { done: false; words: string; signOut?: boolean }

export async function writeOff(
  client: SupabaseClient,
  patientId: number,
  reason: string,
  pin: string,
): Promise<WriteOffAnswer> {
  const { data, error } = await client.rpc('write_off_debt', { patient: patientId, reason, pin })
  if (error?.code === '42501') {
    return { done: false, words: 'Only a doctor, the matron or the admin writes off a debt.' }
  }
  if (error?.code === '22023') return { done: false, words: 'Give a reason first.' }
  if (error)
    return { done: false, words: 'That could not be saved. Check the internet and try again.' }
  if (data === 'written_off' || data === 'nothing_owed') return { done: true }
  if (data === 'locked') return { done: false, words: 'Too many wrong PINs.', signOut: true }
  const words: Record<string, string> = {
    wrong_pin: 'That PIN is not right. Try again.',
    no_pin: 'You have not set a PIN yet. Set one first.',
    still_admitted:
      'This patient is still on the ward. Discharge them first, then write off what they owe.',
  }
  return { done: false, words: words[String(data)] ?? 'That could not be saved. Try again.' }
}
