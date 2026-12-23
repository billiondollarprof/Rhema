/*
 * The antenatal details kept beside a patient's card.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: read or save a record outside the database rules.
 */
import { HOSPITAL_TIME_ZONE } from '../time/zone'
import type { SupabaseClient } from '@supabase/supabase-js'
import { type PatientDetails } from './types'

// ===== When the patient first registered (request 211, 2026-11-16) =====
// An old file carries the month it was first opened at the hospital
// ("November 2024"); anybody else, the day they were added here.
export function firstRegisteredWords(patient: {
  created_at?: string | null
  first_registered_on?: string | null
}): string {
  if (patient.first_registered_on) {
    return new Date(`${patient.first_registered_on}T00:00:00`).toLocaleDateString('en-GB', {
      month: 'long',
      year: 'numeric',
    })
  }
  if (!patient.created_at) return 'Not recorded'
  return new Date(patient.created_at).toLocaleDateString('en-GB', {
    timeZone: HOSPITAL_TIME_ZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

// ===== The antenatal card's details, kept in the antenatal booking =====
// (request 227g, 2026-11-19: "saving what the front desk types into the
// same antenatal booking so the nurse sees it already filled in").
const ANTENATAL_KEYS = {
  marital_status: 'client_marital_status',
  religion: 'client_religion',
  education_level: 'client_education',
  occupation: 'client_occupation',
  next_of_kin_occupation: 'kin_occupation',
  next_of_kin_religion: 'kin_religion',
  next_of_kin_education_level: 'kin_education',
  next_of_kin_age: 'kin_age',
} as const
type AntenatalKey = keyof typeof ANTENATAL_KEYS

// Takes the antenatal details off the patient's own details. antenatal is
// null for anybody not antenatal, so nothing is sent for them.
export function splitAntenatal(details: PatientDetails): {
  patient: PatientDetails
  antenatal: Record<string, string | number | null> | null
} {
  const patient = { ...details }
  const antenatal: Record<string, string | number | null> = {}
  for (const key of Object.keys(ANTENATAL_KEYS) as AntenatalKey[]) {
    antenatal[ANTENATAL_KEYS[key]] = details[key] ?? null
    delete patient[key]
  }
  return { patient, antenatal: details.category === 'antenatal' ? antenatal : null }
}

export async function saveAntenatalDetails(
  client: SupabaseClient,
  patientId: number,
  antenatal: Record<string, string | number | null>,
): Promise<string | null> {
  const { data, error } = await client.rpc('save_antenatal_details', {
    patient: patientId,
    details: antenatal,
  })
  return error || data !== 'saved'
    ? 'The antenatal details could not be saved. Open Edit details and try again.'
    : null
}

// The details back, in the patient form's names, for Edit patient. Empty
// when there are none yet (or this person may not read them).
export async function loadAntenatalDetails(
  client: SupabaseClient,
  patientId: number,
): Promise<Partial<PatientDetails>> {
  const { data } = await client.rpc('antenatal_details', { patient: patientId })
  const found = (data ?? {}) as Record<string, string | number | null>
  const back: Partial<PatientDetails> = {}
  for (const key of Object.keys(ANTENATAL_KEYS) as AntenatalKey[]) {
    ;(back as Record<string, unknown>)[key] = found[ANTENATAL_KEYS[key]] ?? null
  }
  return back
}

// ===== 1b. The antenatal card's answers (request 227g) =====
// Usual answers in a drop down; "Other" lets the Front Desk type any.
export const ANTENATAL_MARITAL = ['Single', 'Married', 'Divorced', 'Separated', 'Widowed']
export const ANTENATAL_RELIGION = ['Christian', 'Muslim', 'Traditional']
export const ANTENATAL_EDUCATION = [
  'None',
  'Primary',
  'Secondary (SSCE)',
  'OND / NCE',
  'HND / Degree',
  'Postgraduate',
]
