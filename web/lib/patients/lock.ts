/*
 * lib/patients/lock.ts: which of a patient's details can still be corrected,
 * and the patient's phone numbers.
 *
 * Why: Anthony, 2026-12-22 (request 358): the name, date of birth and phone
 * number can be corrected for 1 hour after registering, then never again. A
 * new phone number is added beside the old one and may become the main one,
 * the one messages go to.
 *
 * The database holds the lock (migration patient_details_lock). What is here
 * only decides what the form shows, so nobody types into a box that will be
 * refused.
 *
 * Never: log a phone number or a name.
 */
import type { SupabaseClient } from '@supabase/supabase-js'

const HOUR = 60 * 60 * 1000

// ===== 1. What can still be corrected =====
export type DetailTimes = {
  created_at: string
  name_saved_at?: string | null
  birth_saved_at?: string | null
}

// Until when each detail is open. Null: locked. 'empty': never filled in, so
// it can be filled in now.
export type OpenUntil = Date | 'empty' | null
export type DetailLock = { name: OpenUntil; birth: OpenUntil; phone: OpenUntil }

function until(from: string, now: number): Date | null {
  const end = new Date(from).getTime() + HOUR
  return end > now ? new Date(end) : null
}

export function detailLock(
  patient: { date_of_birth: string | null; phone: string | null },
  times: DetailTimes,
  now = Date.now(),
): DetailLock {
  return {
    name: until(times.name_saved_at ?? times.created_at, now),
    birth: patient.date_of_birth ? until(times.birth_saved_at ?? times.created_at, now) : 'empty',
    phone: patient.phone ? until(times.created_at, now) : 'empty',
  }
}

// The times the database keeps for the lock. When they cannot be read, the
// time of registering is used, and the database still has the last word.
export async function loadDetailTimes(
  client: SupabaseClient,
  patient: { id: number; created_at: string },
): Promise<DetailTimes> {
  const { data } = await client
    .from('patients')
    .select('created_at, name_saved_at, birth_saved_at')
    .eq('id', patient.id)
    .maybeSingle()
  return (data as DetailTimes | null) ?? { created_at: patient.created_at }
}

// ===== 2. The patient's phone numbers =====
// The numbers beside the main one, oldest first.
export async function loadOtherPhones(
  client: SupabaseClient,
  patientId: number,
  main: string | null,
): Promise<string[]> {
  const { data } = await client
    .from('patient_phones')
    .select('phone')
    .eq('patient_id', patientId)
    .order('id')
  return ((data as { phone: string }[] | null) ?? [])
    .map((row) => row.phone)
    .filter((phone) => phone !== main)
}

// Add a number, or make one the main number. Answers what is wrong, or null.
export async function addPhone(
  client: SupabaseClient,
  patientId: number,
  phone: string,
  makeMain: boolean,
): Promise<string | null> {
  const { data, error } = await client.rpc('add_patient_phone', {
    patient: patientId,
    new_phone: phone,
    make_main: makeMain,
  })
  if (error) {
    console.warn(`Phone for patient ${patientId} not saved: ${error.code}`)
    return 'The number could not be saved. Try again.'
  }
  if (data === 'already') return 'This patient already has this number.'
  if (data === 'bad_phone') return 'Type 11 digits, like 0803 555 0126.'
  if (data === 'main' || data === 'added') return null
  return 'The number could not be saved. Try again.'
}
