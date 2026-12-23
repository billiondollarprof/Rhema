/*
 * Small checks the patient code shares: phones, the offline copy, and a
 * second tap.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: call the database.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { readCopy, searchCopy } from '../offline/patientCopy'
import { type Sex, type PatientCard, type PatientResult } from './types'

// "Female", "Male", or that it is not recorded yet (an old file).
export function sexWords(sex: Sex | null): string {
  if (sex === 'female') return 'Female'
  if (sex === 'male') return 'Male'
  return 'Sex not recorded'
}

// The signed in person, read from this device (works with no network).
export async function myId(client: SupabaseClient): Promise<string | null> {
  const { data } = await client.auth.getSession()
  return data.session?.user.id ?? null
}

// A copied patient, shaped like a search result (no visit details offline).
export const offline = (patient: PatientCard): PatientResult => ({
  ...patient,
  last_seen: null,
  open_visit: null,
  today: [],
})

// What this device already knows, to show at once while the database is
// asked (Anthony, 2026-11-11: "details that are already loaded just remain,
// so they can easily work offline"). Nothing here waits for the network.
export function knownSearch(staffId: string, typed: string): PatientResult[] {
  return searchCopy(staffId, typed).map(offline)
}

export function knownPatient(staffId: string, id: number): PatientResult | null {
  const copied = readCopy(staffId).find((patient) => patient.id === id)
  return copied ? offline(copied) : null
}

// ===== 2. Phone numbers: one way of writing them =====
// The database keeps 11 digits starting with 0, like 08035550126. People
// type spaces, dashes or +234, so this turns all of those into that form.
export function cleanPhone(typed: string): string {
  const digits = typed.replace(/\D/g, '')
  if (digits.startsWith('234') && digits.length === 13) return '0' + digits.slice(3)
  return digits
}

export function phoneLooksRight(phone: string): boolean {
  return /^0[0-9]{10}$/.test(phone)
}

// ===== 5. Registering and updating =====
// A double tap (or a slow network sending twice) is refused by the database
// with "already registered" (request 131). The first tap saved the patient,
// so this finds that patient, by this person, with this name, just now.
export function isDoubleTap(error: { code?: string; message?: string }): boolean {
  return error.code === '23505' && (error.message ?? '').includes('already registered')
}
