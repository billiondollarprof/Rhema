/*
 * lib/patients/lock.ts: which of a patient's details can still be changed on
 * Edit patient, and the patient's phone numbers.
 *
 * Why: Anthony, 2026-12-27 (request 373): the name, date of birth and sex can
 * be edited 2 times after registering, then never again (lib/patients/
 * edits.ts counts them). The phone number can be corrected for 1 hour, then a
 * new one is added beside it and may become the main one, the one messages go
 * to (request 358, 2026-12-22).
 *
 * The database holds both limits. What is here
 * only decides what the form shows, so nobody types into a box that will be
 * refused.
 *
 * Never: log a phone number or a name.
 */
import type { SupabaseClient } from '@supabase/supabase-js'

const HOUR = 60 * 60 * 1000

// ===== 1. What can still be changed =====
// The phone number. A time: open until then. Null: locked. 'empty': never
// filled in, so it can be filled in now.
export type OpenUntil = Date | 'empty' | null

// True: there is a box for it. `left` is how many of the 2 edits remain.
export type DetailLock = {
  name: boolean
  birth: boolean
  sex: boolean
  phone: OpenUntil
  left: number
  // A baby born here and not named yet: the name comes from Add name.
  baby: boolean
}

export function detailLock(
  patient: {
    date_of_birth: string | null
    sex: string | null
    phone: string | null
    created_at: string
  },
  left: number,
  baby = false,
  now = Date.now(),
): DetailLock {
  const hourEnds = new Date(patient.created_at).getTime() + HOUR
  return {
    name: left > 0 && !baby,
    // A detail that is still empty can always be filled in: it is not an edit.
    birth: left > 0 || !patient.date_of_birth,
    sex: left > 0 || !patient.sex,
    phone: patient.phone ? (hourEnds > now ? new Date(hourEnds) : null) : 'empty',
    left,
    baby,
  }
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
