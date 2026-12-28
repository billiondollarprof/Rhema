/*
 * lib/patients/patients.ts: finding, registering and updating patients.
 *
 * Why: the patients pages, Home (Send to room) and later the lab and
 * pharmacy all need the same patient questions. They live here so every
 * part asks the database the same way, and no part reaches into another's
 * folder.
 *
 * What a patient row holds here is the registration card only (name, date
 * of birth, contact, next of kin). The medical record is separate, with
 * stricter rules, in a later file.
 *
 * Who may do what is decided by the database (patients RLS: the "patients"
 * permission). These functions never widen that.
 *
 * Never: log a patient's name, phone or address. Errors are reported by
 * patient number or error code only.
 *
 * Its pieces are in types.ts, shared.ts, lookup.ts, families.ts and antenatalDetails.ts (request 363, 2026-12-23).
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { addToOutbox, isNetworkFailure } from '../offline/outbox'
import { searchCopy } from '../offline/patientCopy'
import {
  type PatientResult,
  CARD_COLUMNS,
  type PatientCard,
  type PatientDetails,
  type Sex,
  type Category,
} from './types'
import { cleanPhone, myId, offline, isDoubleTap, phoneLooksRight } from './shared'
import { splitAntenatal, saveAntenatalDetails } from './antenatalDetails'
import { withVisits, justRegistered } from './lookup'

// Kept reachable from here, so nobody who uses them had to change.
export { getPatient, justRegistered } from './lookup'

// Kept reachable from here, so nobody who uses them had to change.
export {
  type Sex,
  type Category,
  type PatientCard,
  type PatientDetails,
  type PatientResult,
  type TodayVisit,
  CARD_COLUMNS,
} from './types'
export { sexWords, knownSearch, knownPatient, cleanPhone, phoneLooksRight } from './shared'
export {
  startFamily,
  familyMembers,
  familyNumber,
  type FamilyDetails,
  type Family,
  EMPTY_FAMILY,
  loadFamily,
  updateFamily,
  registerFamily,
  type FamilyResult,
  searchFamilies,
} from './families'
export {
  firstRegisteredWords,
  splitAntenatal,
  saveAntenatalDetails,
  loadAntenatalDetails,
  ANTENATAL_MARITAL,
  ANTENATAL_RELIGION,
  ANTENATAL_EDUCATION,
} from './antenatalDetails'

// ===== 3. Searching =====
// By name (any part), patient number, or phone. Newest first.
export async function searchPatients(
  client: SupabaseClient,
  typed: string,
): Promise<PatientResult[]> {
  const words = typed.trim()
  let query = client
    .from('patients')
    .select(CARD_COLUMNS)
    .is('voided_at', null)
    .order('created_at', { ascending: false })
    .limit(30)

  // A family card number (FAM-000012, or just FAM-12): every member.
  const familyNumber = words.toUpperCase().match(/^FAM-?0*(\d{1,6})$/)
  if (familyNumber) {
    const wanted = 'FAM-' + familyNumber[1].padStart(6, '0')
    const { data: family } = await client
      .from('families')
      .select('id')
      .eq('family_number', wanted)
      .maybeSingle()
    if (!family) return []
    const { data } = await client
      .from('patients')
      .select(CARD_COLUMNS)
      .is('voided_at', null)
      .eq('family_id', (family as { id: number }).id)
      .order('created_at')
    return withVisits(client, (data as unknown as PatientCard[] | null) ?? [])
  }

  if (words) {
    const phone = cleanPhone(words)
    const number = words.toUpperCase()
    // Commas and brackets would break the search filter, so they are taken
    // out of what was typed.
    const safe = words.replace(/[,()]/g, ' ')
    const parts = [
      `full_name.ilike.%${safe}%`,
      `patient_number.ilike.%${number.replace(/[,()]/g, '')}%`,
    ]
    if (phone.length >= 4) {
      parts.push(`phone.like.%${phone}%`)
      // Any of their other numbers finds them too (request 358).
      const { data: others } = await client
        .from('patient_phones')
        .select('patient_id')
        .like('phone', `%${phone}%`)
        .limit(30)
      const ids = ((others as { patient_id: number }[] | null) ?? []).map((row) => row.patient_id)
      if (ids.length) parts.push(`id.in.(${ids.join(',')})`)
    }
    query = query.or(parts.join(','))
  }

  const { data, error } = await query
  // No network: search the copy on this device (request 128, step 3).
  if (isNetworkFailure(error)) {
    const me = await myId(client)
    return me ? searchCopy(me, typed).map(offline) : []
  }
  if (error || !data) return []
  return withVisits(client, data as unknown as PatientCard[])
}

// ===== 4. "Is this patient already registered?" =====
// Same name (ignoring capitals and spaces) and same date of birth. The
// phone is shown with each match so the front desk can tell.
export async function findPossibleDuplicates(
  client: SupabaseClient,
  name: string,
  dateOfBirth: string,
): Promise<PatientResult[]> {
  const cleanName = name.trim().replace(/\s+/g, ' ')
  if (cleanName.length < 2 || !dateOfBirth) return []
  const { data } = await client
    .from('patients')
    .select(CARD_COLUMNS)
    .is('voided_at', null)
    .eq('date_of_birth', dateOfBirth)
    .ilike('full_name', cleanName.replace(/[%_]/g, ''))
    .limit(5)
  return withVisits(client, (data as unknown as PatientCard[] | null) ?? [])
}

export async function registerPatient(
  client: SupabaseClient,
  details: PatientDetails,
  staffId: string,
): Promise<{ patient: PatientCard | null; problem: string | null; queued?: boolean }> {
  const { patient: values, antenatal } = splitAntenatal(details)
  const { data, error } = await client
    .from('patients')
    .insert({ ...values, created_by: staffId })
    .select(CARD_COLUMNS)
    .single()
  // The antenatal card's details go into the booking (request 227g).
  if (!error && data && antenatal) {
    await saveAntenatalDetails(client, (data as unknown as PatientCard).id, antenatal)
  }
  if (error && isDoubleTap(error)) {
    const first = await justRegistered(client, staffId, details.full_name)
    if (first) return { patient: first, problem: null }
  }
  // No network: keep it on this device; it registers when the network is
  // back (request 128, step 3). Only the patient's own details go in the
  // queue: the antenatal card's details are added later with Edit details.
  if (isNetworkFailure(error)) {
    addToOutbox(staffId, {
      kind: 'register',
      label: details.full_name,
      values: { ...values, created_by: staffId },
    })
    return { patient: null, problem: null, queued: true }
  }
  if (error) {
    console.warn(`Patient could not be registered: ${error.code}`)
    return {
      patient: null,
      problem: 'The patient could not be saved. Check the details and try again.',
    }
  }
  return { patient: data as unknown as PatientCard, problem: null }
}

// Register from old file (request 128): the name and the phone, and the
// date of birth and sex if the old file has them (Anthony, 2026-11-02:
// "they can add or skip it"). The database still gives the patient their
// own RMC number.
// The optional parts of an old file (Anthony, 2026-11-16: "add the other
// fields but collapse them").
export type OldFileExtras = Partial<
  Pick<
    PatientCard,
    | 'email'
    | 'address'
    | 'town'
    | 'lga'
    | 'state'
    | 'next_of_kin_name'
    | 'next_of_kin_relationship'
    | 'next_of_kin_phone'
    | 'first_registered_on'
    // Joining a family started on another old file (request 227o).
    | 'family_id'
  >
>

export async function registerFromOldFile(
  client: SupabaseClient,
  fullName: string,
  phone: string | null,
  staffId: string,
  dateOfBirth: string | null = null,
  sex: Sex | null = null,
  // Individual, family or antenatal (request 192, 2026-11-16).
  category: Category = 'individual',
  // The rest of the card, if the old file has it (request 196c).
  extras: OldFileExtras = {},
): Promise<{ patient: PatientCard | null; problem: string | null }> {
  const cleanName = fullName.trim().replace(/\s+/g, ' ')
  const { data, error } = await client
    .from('patients')
    .insert({
      full_name: cleanName,
      phone,
      date_of_birth: dateOfBirth,
      sex,
      category,
      ...extras,
      from_old_file: true,
      created_by: staffId,
    })
    .select(CARD_COLUMNS)
    .single()
  if (error && isDoubleTap(error)) {
    const first = await justRegistered(client, staffId, cleanName)
    if (first) return { patient: first, problem: null }
  }
  if (error) {
    console.warn(`Old file patient could not be registered: ${error.code}`)
    return {
      patient: null,
      problem: 'The patient could not be saved. Check the internet and try again.',
    }
  }
  return { patient: data as unknown as PatientCard, problem: null }
}

// Patients already registered with this phone number, so the Front Desk
// does not register the same person twice from an old file.
export async function findSamePhone(
  client: SupabaseClient,
  phone: string,
): Promise<PatientResult[]> {
  if (!phoneLooksRight(phone)) return []
  const { data } = await client
    .from('patients')
    .select(CARD_COLUMNS)
    .is('voided_at', null)
    .eq('phone', phone)
    .limit(5)
  return withVisits(client, (data as unknown as PatientCard[] | null) ?? [])
}

export async function updatePatient(
  client: SupabaseClient,
  id: number,
  details: PatientDetails,
  // Details that are locked or not changed (requests 358 and 373): left out,
  // so saving the rest of the form never touches them.
  leftOut: ('full_name' | 'date_of_birth' | 'sex' | 'phone')[] = [],
): Promise<string | null> {
  const { patient, antenatal } = splitAntenatal(details)
  const values: Partial<typeof patient> = { ...patient }
  for (const key of leftOut) delete values[key]
  const { error } = await client.from('patients').update(values).eq('id', id)
  if (!error && antenatal) {
    const problem = await saveAntenatalDetails(client, id, antenatal)
    if (problem) return problem
  }
  if (error) {
    console.warn(`Patient ${id} could not be updated: ${error.code}`)
    // The limit was reached while the form was open.
    const why = error.message ?? ''
    if (why.includes('details locked: edits used'))
      return 'The name, date of birth and sex were already edited 2 times, so they are locked.'
    if (why.includes('details locked: baby'))
      return 'A doctor, nurse or matron adds the baby’s name on the medical record.'
    if (why.includes('details locked: cannot be emptied'))
      return 'The name, date of birth and sex cannot be left empty.'
    if (why.includes('details locked'))
      return 'The phone number can only be corrected within 1 hour. Open the patient again and add the new number.'
    return 'The changes could not be saved. Check the details and try again.'
  }
  return null
}

// ===== 6. Sending a patient to a room =====
// How urgent a visit is (request 219c, number 1). The queue shows
// emergencies first, then urgent, then everybody else by waiting time.
export type Priority = 'emergency' | 'urgent' | 'normal'
export const PRIORITIES: [Priority, string][] = [
  ['normal', 'Normal'],
  ['urgent', 'Urgent'],
  ['emergency', 'Emergency'],
]

export async function sendToRoom(
  client: SupabaseClient,
  patientId: number,
  roomId: number,
  note: string,
  staffId: string,
  // How urgent (request 219c, number 1): emergency, urgent or normal.
  priority: Priority = 'normal',
): Promise<string | null> {
  const { error } = await client.from('queue_entries').insert({
    patient_id: patientId,
    room_id: roomId,
    note: note.trim() || null,
    sent_by: staffId,
    priority,
  })
  if (!error) return null
  if (error.code === '23505')
    return 'This patient is already waiting in a room. Finish that visit first.'
  console.warn(`Patient ${patientId} could not be sent to a room: ${error.code}`)
  return 'The patient could not be sent. Try again.'
}

export async function loadRooms(
  client: SupabaseClient,
): Promise<{ id: number; name: string; kind: string }[]> {
  const { data } = await client
    .from('rooms')
    .select('id, name, kind')
    .eq('is_active', true)
    .order('id', { ascending: true })
  return (data as { id: number; name: string; kind: string }[] | null) ?? []
}
