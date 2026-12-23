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
 */
import { HOSPITAL_TIME_ZONE } from '../time/zone'
import type { SupabaseClient } from '@supabase/supabase-js'
import { addToOutbox, isNetworkFailure } from '../offline/outbox'
import { readCopy, searchCopy } from '../offline/patientCopy'

// ===== 1. Shapes =====
export type Sex = 'female' | 'male'
export type Category = 'individual' | 'family' | 'antenatal'

export type PatientCard = {
  id: number
  patient_number: string
  full_name: string
  // Empty only for a patient registered from an old file (request 128),
  // until somebody fills them in.
  date_of_birth: string | null
  sex: Sex | null
  category: Category
  phone: string | null
  email: string | null
  address: string | null
  town: string | null
  lga: string | null
  state: string | null
  country: string
  next_of_kin_name: string | null
  next_of_kin_relationship: string | null
  next_of_kin_phone: string | null
  // The antenatal card's extra details (request 227g): asked only when the
  // category is Antenatal. Never columns of the patient: they are kept in
  // the antenatal booking (save_antenatal_details), read back with
  // loadAntenatalDetails.
  marital_status?: string | null
  religion?: string | null
  education_level?: string | null
  occupation?: string | null
  next_of_kin_occupation?: string | null
  next_of_kin_religion?: string | null
  next_of_kin_education_level?: string | null
  next_of_kin_age?: number | null
  // Registered with only a name, a phone and the old paper file.
  from_old_file: boolean
  // The family this patient belongs to, and its card number (FAM-000012).
  family_id: number | null
  family: { family_number: string } | null
  created_at: string
  // An old file: the month it was first opened at the hospital (the 1st of
  // that month), chosen on Register from old file (request 211).
  first_registered_on?: string | null
}

// What the full form fills in. The number, the author and the times are
// never typed: the database sets them. The full form always asks for the
// date of birth and sex.
export type PatientDetails = Omit<
  PatientCard,
  | 'id'
  | 'patient_number'
  | 'created_at'
  | 'from_old_file'
  | 'date_of_birth'
  | 'sex'
  | 'family'
  | 'first_registered_on'
> & { date_of_birth: string; sex: Sex }

// A search result also says when the patient was last seen (their last
// visit in the queue), and whether they are in the hospital now.
export type PatientResult = PatientCard & {
  last_seen: string | null
  open_visit: { id: number; status: string; room: string } | null
  // Today's visits, oldest first: where they were, from when to when, and
  // how each one ended (requests 140 and 147).
  today: TodayVisit[]
}

export type TodayVisit = {
  room: string
  from: string
  to: string | null
  reason: string | null
}

// Also used for the device copy (lib/offline/patientCopy).
export const CARD_COLUMNS =
  'id, patient_number, full_name, date_of_birth, sex, category, phone, email, address, town, lga, state, country, next_of_kin_name, next_of_kin_relationship, next_of_kin_phone, from_old_file, family_id, family:families(family_number), created_at, first_registered_on'

// "Female", "Male", or that it is not recorded yet (an old file).
export function sexWords(sex: Sex | null): string {
  if (sex === 'female') return 'Female'
  if (sex === 'male') return 'Male'
  return 'Sex not recorded'
}

// The signed in person, read from this device (works with no network).
async function myId(client: SupabaseClient): Promise<string | null> {
  const { data } = await client.auth.getSession()
  return data.session?.user.id ?? null
}

// A copied patient, shaped like a search result (no visit details offline).
const offline = (patient: PatientCard): PatientResult => ({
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

// Add "last seen" and "in the hospital now" to a list of patients.
async function withVisits(
  client: SupabaseClient,
  patients: PatientCard[],
): Promise<PatientResult[]> {
  if (patients.length === 0) return []
  const { data } = await client
    .from('queue_entries')
    .select('id, patient_id, status, created_at, finished_at, finish_reason, room:rooms(name)')
    .in(
      'patient_id',
      patients.map((patient) => patient.id),
    )
    .order('created_at', { ascending: false })

  type Visit = {
    id: number
    patient_id: number
    status: string
    created_at: string
    finished_at: string | null
    finish_reason: string | null
    room: { name: string } | null
  }
  const visits = (data as unknown as Visit[] | null) ?? []
  return patients.map((patient) => {
    const mine = visits.filter((visit) => visit.patient_id === patient.id)
    const open = mine.find((visit) => visit.status !== 'done')
    const midnight = new Date()
    midnight.setHours(0, 0, 0, 0)
    return {
      ...patient,
      last_seen: mine[0]?.created_at ?? null,
      open_visit: open ? { id: open.id, status: open.status, room: open.room?.name ?? '' } : null,
      today: mine
        .filter((visit) => new Date(visit.created_at) >= midnight)
        .reverse()
        .map((visit) => ({
          room: visit.room?.name ?? 'A room',
          from: visit.created_at,
          to: visit.finished_at,
          reason: visit.finish_reason,
        })),
    }
  })
}

export async function getPatient(
  client: SupabaseClient,
  id: number,
): Promise<PatientResult | null> {
  const { data, error } = await client
    .from('patients')
    .select(CARD_COLUMNS)
    .eq('id', id)
    .maybeSingle()
  // No network: the copy on this device, if this patient is in it.
  if (isNetworkFailure(error)) {
    const me = await myId(client)
    const copied = me ? readCopy(me).find((patient) => patient.id === id) : undefined
    return copied ? offline(copied) : null
  }
  if (!data) return null
  const [withVisit] = await withVisits(client, [data as unknown as PatientCard])
  return withVisit ?? null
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

// ===== 5. Registering and updating =====
// A double tap (or a slow network sending twice) is refused by the database
// with "already registered" (request 131). The first tap saved the patient,
// so this finds that patient, by this person, with this name, just now.
function isDoubleTap(error: { code?: string; message?: string }): boolean {
  return error.code === '23505' && (error.message ?? '').includes('already registered')
}

async function justRegistered(
  client: SupabaseClient,
  staffId: string,
  fullName: string,
): Promise<PatientCard | null> {
  const { data } = await client
    .from('patients')
    .select(CARD_COLUMNS)
    .eq('created_by', staffId)
    .eq('full_name', fullName)
    .gte('created_at', new Date(Date.now() - 2 * 60 * 1000).toISOString())
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  return (data as unknown as PatientCard | null) ?? null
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

// ===== 6. Families (request 128, step 2) =====
// Start a family from a registered patient; answers the family's id. Tapped
// twice, the database answers the same family.
export async function startFamily(
  client: SupabaseClient,
  patientId: number,
): Promise<number | null> {
  const { data, error } = await client.rpc('start_family', { patient: patientId })
  if (error || typeof data !== 'number') return null
  return data
}

// Everybody in a family, oldest registration first.
export async function familyMembers(
  client: SupabaseClient,
  familyId: number,
): Promise<PatientCard[]> {
  const { data } = await client
    .from('patients')
    .select(CARD_COLUMNS)
    .is('voided_at', null)
    .eq('family_id', familyId)
    .order('created_at')
  return (data as unknown as PatientCard[] | null) ?? []
}

export async function familyNumber(
  client: SupabaseClient,
  familyId: number,
): Promise<string | null> {
  const { data } = await client
    .from('families')
    .select('family_number')
    .eq('id', familyId)
    .maybeSingle()
  return (data as { family_number: string } | null)?.family_number ?? null
}

// ===== 6b. The family file first (request 228b, 2026-11-20) =====
// A family has its own details: the family name (the surname), a phone and
// the address. The date it was registered is set by the database.
export type FamilyDetails = {
  name: string
  phone: string | null
  address: string | null
  town: string | null
  lga: string | null
  state: string | null
  country: string
}

// A family registered before 2026-11-20 may have no name.
export type Family = Omit<FamilyDetails, 'name'> & {
  name: string | null
  id: number
  // 'antenatal' for a family made when a baby born here got its name
  // (request 335); 'family' for every other.
  kind?: 'family' | 'antenatal'
  family_number: string
  created_at: string
}

export const EMPTY_FAMILY: FamilyDetails = {
  name: '',
  phone: null,
  address: null,
  town: null,
  lga: null,
  state: null,
  country: 'Nigeria',
}

const FAMILY_COLUMNS =
  'id, family_number, name, phone, address, town, lga, state, country, created_at, kind'

export async function loadFamily(client: SupabaseClient, familyId: number): Promise<Family | null> {
  const { data } = await client
    .from('families')
    .select(FAMILY_COLUMNS)
    .eq('id', familyId)
    .maybeSingle()
  return (data as Family | null) ?? null
}

// The Front Desk changes the family's name, phone or address (Anthony,
// 2026-11-20: "There should be a way to edit the family address"). The
// database refuses anybody else.
export async function updateFamily(
  client: SupabaseClient,
  familyId: number,
  details: FamilyDetails,
): Promise<string | null> {
  const { error } = await client.from('families').update(details).eq('id', familyId)
  if (error) {
    console.warn(`Family ${familyId} could not be updated: ${error.code}`)
    return 'The family could not be saved. Check the details and try again.'
  }
  return null
}

// Register a new family with its first member, in one step: both are saved
// or neither, so a family is never empty. The member's address boxes left
// empty take the family's. With no network the two wait on this device
// together and are sent by themselves when it is back (request 230d).
export async function registerFamily(
  client: SupabaseClient,
  family: FamilyDetails,
  member: Record<string, unknown> & { full_name: string },
  staffId: string,
  // No network: wait on this device and send by itself when the network is
  // back (request 230d). Register from old file says no: its files need the
  // network, so it asks to try again instead.
  queueIfOffline = true,
): Promise<{
  patient: PatientCard | null
  familyId: number | null
  problem: string | null
  queued?: boolean
}> {
  const filled: Record<string, unknown> = { ...member }
  for (const key of ['address', 'town', 'lga', 'state'] as const) {
    if (!filled[key]) filled[key] = family[key]
  }
  if (!filled.country) filled.country = family.country
  const { data, error } = await client.rpc('register_family', { family, member: filled })
  let patientId = (data as { patient_id?: number } | null)?.patient_id ?? null
  let familyId = (data as { family_id?: number } | null)?.family_id ?? null
  // A double tap: the first tap saved them; find that member.
  if (error && isDoubleTap(error)) {
    const first = await justRegistered(client, staffId, member.full_name)
    patientId = first?.id ?? null
    familyId = first?.family_id ?? null
  } else if (isNetworkFailure(error)) {
    if (queueIfOffline) {
      addToOutbox(staffId, {
        kind: 'family',
        label: `${family.name} family`,
        family,
        member: filled as Record<string, unknown> & { full_name: string },
      })
      return { patient: null, familyId: null, problem: null, queued: true }
    }
    return {
      patient: null,
      familyId: null,
      problem:
        'No network. A new family from an old file needs the network. Try again when it is back.',
    }
  } else if (error) {
    console.warn(`Family could not be registered: ${error.code}`)
    return {
      patient: null,
      familyId: null,
      problem: 'The family could not be saved. Check the details and try again.',
    }
  }
  const patient = patientId ? await getPatient(client, patientId) : null
  return { patient, familyId, problem: patient ? null : 'Saved. Find the family to open it.' }
}

// Families whose name starts with what was typed (Find patient: "James"
// shows the James family, with how many members it has).
export type FamilyResult = Family & { members: number }

export async function searchFamilies(
  client: SupabaseClient,
  typed: string,
): Promise<FamilyResult[]> {
  const words = typed
    .trim()
    .replace(/[,()%_]/g, ' ')
    .trim()
  if (words.length < 2) return []
  const { data, error } = await client
    .from('families')
    .select(`${FAMILY_COLUMNS}, patients(count)`)
    .ilike('name', `${words}%`)
    .order('name')
    .limit(10)
  if (error || !data) return []
  type Row = Family & { patients: { count: number }[] }
  return (data as unknown as Row[]).map(({ patients, ...family }) => ({
    ...family,
    members: patients[0]?.count ?? 0,
  }))
}

export async function updatePatient(
  client: SupabaseClient,
  id: number,
  details: PatientDetails,
  // Details that are locked (request 358): left out, so saving the rest of
  // the form never touches them.
  locked: ('full_name' | 'date_of_birth' | 'phone')[] = [],
): Promise<string | null> {
  const { patient, antenatal } = splitAntenatal(details)
  const values: Partial<typeof patient> = { ...patient }
  for (const key of locked) delete values[key]
  const { error } = await client.from('patients').update(values).eq('id', id)
  if (!error && antenatal) {
    const problem = await saveAntenatalDetails(client, id, antenatal)
    if (problem) return problem
  }
  if (error) {
    console.warn(`Patient ${id} could not be updated: ${error.code}`)
    // The hour ended while the form was open.
    if ((error.message ?? '').includes('details locked'))
      return 'The name, date of birth and phone number can only be corrected within 1 hour. Open the patient again.'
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
