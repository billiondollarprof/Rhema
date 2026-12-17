/*
 * lib/record/antenatal.ts: reading and saving the antenatal booking and the
 * operation consent (request 170, 2026-11-09).
 *
 * Why: the hospital's antenatal card, word for word from the matron: extra
 * next of kin details, the routine tests, previous pregnancies (and the baby
 * if it died), the totals, "Would you like your delivery to be documented?
 * (photos and video)", and a consent form for an operation, for any
 * patient. A tick stands for each signature, with the name and the date.
 *
 * Never: save in somebody else's name, or show any of this outside the
 * opened medical record (the database refuses both).
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { prepareSignature, uploadFile } from '../files/files'
import { OLD_OPENING } from './opening'
import { saveAndCheck } from './record'

// ===== 1. Shapes and words =====
export const TEST_WORDS: [string, string][] = [
  ['pcv', 'PCV'],
  ['rvs', 'RVS'],
  ['blood_group', 'Blood group'],
  ['genotype', 'Genotype'],
  ['hepatitis_b', 'Hepatitis B'],
  ['hepatitis_c', 'Hepatitis C'],
  ['urinalysis', 'Urinalysis'],
  ['rbs_fbs', 'RBS / FBS'],
  ['h_pylori', 'H. pylori'],
  ['pt', 'PT'],
]
export const testWords = (test: string) => TEST_WORDS.find(([key]) => key === test)?.[1] ?? test

type Voided = {
  voided_at: string | null
  void_reason: string | null
  voider: { full_name: string } | null
}

export type Booking = {
  patient_id: number
  kin_occupation: string | null
  kin_religion: string | null
  kin_education: string | null
  kin_age: number | null
  kin_tribe: string | null
  abortions: number | null
  miscarriages: number | null
  total_pregnancies: number | null
  parity: string | null
  documented_delivery: boolean | null
  documented_answered_at: string | null
  answerer: { full_name: string } | null
  // The woman herself (2026-11-16, the card's "client details").
  client_marital_status: string | null
  client_religion: string | null
  client_education: string | null
  client_occupation: string | null
  client_tribe: string | null
  // The medical history ticklist: asked, and which ones were yes.
  history_asked: boolean
  history_yes: string[]
  surgery_type: string | null
  surgery_reason: string | null
}

// One antenatal visit, a row of the card's "Anti-natal record" table.
export type Visit = Voided & {
  id: number
  visit_on: string
  fundal_height: number | null
  presentation: string | null
  position: string | null
  foetal_heart: number | null
  urine_protein: string | null
  urine_sugar: string | null
  systolic: number | null
  diastolic: number | null
  pulse: number | null
  respiration: number | null
  weight_kg: number | null
  hb: number | null
  oedema: string | null
  drugs_given: string[]
  remark: string | null
  return_on: string | null
  created_at: string
  recorder: { full_name: string } | null
}

// The choices on the card, picked not typed (Anthony, 2026-11-16).
export const PRESENTATIONS = ['Cephalic', 'Breech', 'Transverse', 'Oblique', 'Not yet palpable']
export const POSITIONS = ['LOA', 'ROA', 'LOT', 'ROT', 'LOP', 'ROP', 'Not determined']
export const DIPSTICK = ['Nil', 'Trace', '+', '++', '+++']
export const OEDEMA = ['Nil', '+', '++', '+++']
export const ROUTINE_DRUGS = [
  'Ferrous sulphate',
  'Folic acid',
  'Vitamin B complex',
  'Calcium',
  'Multivitamin',
  'Sulfadoxine and pyrimethamine (IPT)',
  'Tetanus toxoid',
]
export const MARITAL = ['Single', 'Married', 'Divorced', 'Widowed', 'Separated']
export const RELIGIONS = ['Christian', 'Muslim', 'Traditional', 'Other']
export const EDUCATION = [
  'None',
  'Primary',
  'Secondary',
  'OND',
  'NCE',
  'HND',
  'BSc',
  'Postgraduate',
]
// The card's medical history as it started. Since 2026-11-26 (request 254)
// the screen reads the hospital's list (pick_options, antenatal_history),
// which began with these same lines and grows with what staff save.
export const HISTORY = [
  'Diabetes mellitus',
  'Chronic nephritis',
  'Previous accident',
  'Rickets',
  'Tuberculosis',
  'Epilepsy',
  'Asthma',
  'Anaemia',
  'Sickle cell anaemia',
  'Hypertension',
  // The matron, 2026-11-26 (request 253): "there's eclampsia, but there's no
  // pre-eclampsia... they need that column for pre-eclampsia."
  'Pre-eclampsia',
  'Eclampsia',
  // The matron's note, 2026-11-26 (request 254): "Spotting in pregnancy...
  // threatening miscarriage." Threatened abortion is the same thing, so it
  // is one line that either word finds.
  'Spotting in pregnancy',
  'Threatened miscarriage (threatened abortion)',
]
export const SURGERIES = [
  'Caesarean section',
  'Myomectomy',
  'Appendicectomy',
  'Hernia repair',
  'D and C',
  'Ectopic pregnancy surgery',
]

export type AntenatalTest = Voided & {
  id: number
  test: string
  result: string
  tested_on: string | null
  created_at: string
  recorder: { full_name: string } | null
}

export type Pregnancy = Voided & {
  id: number
  born_on: string | null
  duration: string | null
  birth_weight: string | null
  delivery_method: string | null
  baby_sex: 'female' | 'male' | null
  baby_died: boolean
  age_at_death: string | null
  cause_of_death: string | null
  created_at: string
  recorder: { full_name: string } | null
}

export type Consent = Voided & {
  id: number
  consenting_name: string
  operation: string
  relationship: string | null
  address: string | null
  consented_on: string
  witness_name: string | null
  witnessed_on: string | null
  created_at: string
  recorder: { full_name: string } | null
  // The scanned signature, one of the patient's files (request 227l).
  signature_key?: string | null
}

const VOID = 'voided_at, void_reason, voider:staff!voided_by(full_name)'

// ===== 2. Read =====
export async function loadAntenatal(client: SupabaseClient, patientId: number) {
  const [booking, tests, pregnancies, visits] = await Promise.all([
    client
      .from('antenatal_bookings')
      .select(
        'patient_id, kin_occupation, kin_religion, kin_education, kin_age, kin_tribe, abortions, miscarriages, total_pregnancies, parity, documented_delivery, documented_answered_at, answerer:staff!documented_answered_by(full_name), client_marital_status, client_religion, client_education, client_occupation, client_tribe, history_asked, history_yes, surgery_type, surgery_reason',
      )
      .eq('patient_id', patientId)
      .maybeSingle(),
    client
      .from('antenatal_tests')
      .select(
        `id, test, result, tested_on, created_at, recorder:staff!recorded_by(full_name), ${VOID}`,
      )
      .eq('patient_id', patientId)
      .order('created_at'),
    client
      .from('previous_pregnancies')
      .select(
        `id, born_on, duration, birth_weight, delivery_method, baby_sex, baby_died, age_at_death, cause_of_death, created_at, recorder:staff!recorded_by(full_name), ${VOID}`,
      )
      .eq('patient_id', patientId)
      .order('born_on', { nullsFirst: false }),
    client
      .from('antenatal_visits')
      .select(
        `id, visit_on, fundal_height, presentation, position, foetal_heart, urine_protein, urine_sugar, systolic, diastolic, pulse, respiration, weight_kg, hb, oedema, drugs_given, remark, return_on, created_at, recorder:staff!recorded_by(full_name), ${VOID}`,
      )
      .eq('patient_id', patientId)
      .order('visit_on', { ascending: false })
      .order('created_at', { ascending: false }),
  ])
  return {
    booking: (booking.data as unknown as Booking | null) ?? null,
    tests: (tests.data as unknown as AntenatalTest[] | null) ?? [],
    pregnancies: (pregnancies.data as unknown as Pregnancy[] | null) ?? [],
    visits: (visits.data as unknown as Visit[] | null) ?? [],
  }
}

export async function loadConsents(client: SupabaseClient, patientId: number): Promise<Consent[]> {
  const { data } = await client
    .from('operation_consents')
    .select(
      `id, consenting_name, operation, relationship, address, consented_on, witness_name, witnessed_on, created_at, signature_key, recorder:staff!recorded_by(full_name), ${VOID}`,
    )
    .eq('patient_id', patientId)
    .order('created_at', { ascending: false })
  return (data as unknown as Consent[] | null) ?? []
}

// ===== 3. Save the booking (one per patient: insert the first time) =====
export async function saveBooking(
  client: SupabaseClient,
  patientId: number,
  staffId: string,
  values: Partial<Omit<Booking, 'patient_id' | 'answerer' | 'documented_answered_at'>> & {
    documented_answered_by?: string | null
    documented_answered_at?: string | null
  },
  exists: boolean,
): Promise<string | null> {
  const row = { ...values, updated_by: staffId }
  // The changed row is read back: the database answers an update it may
  // not make with no row and no error, so without this the screen said
  // "Saved" while nothing was written (request 248, found 2026-11-25). An
  // old opening is not tried again: the screen sends the person back to
  // open the record again (saveAndCheck, in record.ts, request 252).
  const { error, oldOpening } = await saveAndCheck(async () => {
    const { data, error } = exists
      ? await client
          .from('antenatal_bookings')
          .update(row)
          .eq('patient_id', patientId)
          .select('patient_id')
      : await client
          .from('antenatal_bookings')
          .insert({ ...row, patient_id: patientId })
          .select('patient_id')
    return { error, wrote: !error && (data?.length ?? 0) > 0 }
  })
  if (oldOpening) return OLD_OPENING
  if (error) {
    console.warn(`Antenatal booking for patient ${patientId} could not be saved: ${error.code}`)
    return error.code === '23514'
      ? 'One of the numbers is outside the normal range. Check it and try again.'
      : 'That could not be saved. Check the internet and try again.'
  }
  return null
}

// ===== 4. The doctor's dispensed notice (request 171c) =====
export async function markDispenseSeen(client: SupabaseClient, prescriptionId: number) {
  await client.rpc('mark_dispense_seen', { prescription: prescriptionId })
}

// ===== The scanned signature of a consent (request 227l) =====
// Shrinks it, stores it with the patient's files, and answers its key for
// the consent, or the words to show when it cannot be used.
export async function storeSignature(
  client: SupabaseClient,
  patientId: number,
  file: File,
  operation: string,
): Promise<{ key: string } | string> {
  const ready = await prepareSignature(file)
  if (typeof ready === 'string') return ready
  const named = {
    ...ready,
    name: `Consent signature, ${operation.trim().slice(0, 60)}${ready.name.slice(ready.name.lastIndexOf('.'))}`,
  }
  const stored = await uploadFile(client, named, 'record')
  if (typeof stored === 'string') return stored
  const { data, error } = await client.rpc('add_patient_file', {
    patient: patientId,
    key: stored.key,
    name: named.name,
    type: named.type,
    size: named.size,
  })
  if (error || (data !== 'added' && data !== 'already_added'))
    return 'The signature could not be saved. Check the internet and try again.'
  return { key: stored.key }
}

// ===== The consent to be filmed for social media (request 340) =====
// Anthony, 2026-12-17: a checkbox in the antenatal record, beside the
// operation consent, before a mother appears in a video the hospital posts.
export type MediaConsent = Voided & {
  id: number
  consented_on: string
  created_at: string
  recorder: { full_name: string } | null
}

export async function loadMediaConsents(
  client: SupabaseClient,
  patientId: number,
): Promise<MediaConsent[]> {
  const { data } = await client
    .from('media_consents')
    .select(`id, consented_on, created_at, recorder:staff!recorded_by(full_name), ${VOID}`)
    .eq('patient_id', patientId)
    .order('created_at', { ascending: false })
  return (data as unknown as MediaConsent[] | null) ?? []
}
