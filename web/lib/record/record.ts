/*
 * lib/record/record.ts: reading and writing a patient's medical record.
 *
 * Why: the record page (and later the nursing station and the doctor's
 * consultation) use the same calls. Kept here, in one place.
 *
 * The order matters: openRecord() must be called first. It writes "who
 * opened this record" to the database, and the database only answers for a
 * record opened by this person in the last 12 hours (see the migration
 * 20261029160000_medical_record.sql). Opening again is harmless.
 *
 * Nothing is ever deleted. voidItem() marks a line as voided with a reason;
 * the line stays, greyed and crossed out.
 *
 * Never: log a value from the record. Errors are reported by table and id.
 *
 * Its pieces are in types.ts, openAndSave.ts and words.ts (request 363, 2026-12-23).
 */
import { serverNow } from '../time/serverTime'
import type { SupabaseClient } from '@supabase/supabase-js'
import { addToOutbox, isNetworkFailure } from '@/lib/offline/outbox'
import { OLD_OPENING } from './opening'
import {
  type MedicalRecord,
  type Profile,
  type Allergy,
  type Condition,
  type Medication,
  type StatusChange,
  type DoseGiven,
  type Vitals,
  type VitalExtra,
  type Note,
  type Consultation,
  type VoidableTable,
  type MedicationStatus,
  type VitalMeasure,
} from './types'
import { saveAndCheck } from './openAndSave'
import { ENTRY_WORDS } from './words'

// Kept reachable from here, so nobody who uses them had to change.
export {
  type MedicationStatus,
  type Profile,
  type Allergy,
  type Condition,
  type Medication,
  type StatusChange,
  type DoseGiven,
  type Vitals,
  type Note,
  type Consultation,
  type VitalExtra,
  type VitalMeasure,
  type MedicalRecord,
  type VoidableTable,
} from './types'
export { openRecord, openingIsOld, saveAndCheck, OLD_OPENING_EVENT } from './openAndSave'
export { MEDICATION_STATUS, CORRECT_MINUTES, stillCorrectable, VOID_REASONS, when } from './words'

const VOID = 'id, voided_at, void_reason, voider:staff!voided_by(full_name)'

export async function loadRecord(
  client: SupabaseClient,
  patientId: number,
): Promise<MedicalRecord | null> {
  const byPatient = (table: string, columns: string, order: string) =>
    client
      .from(table)
      .select(columns)
      .eq('patient_id', patientId)
      .order(order, { ascending: false })

  const [
    profile,
    allergies,
    conditions,
    medications,
    statusChanges,
    doses,
    vitals,
    nursing,
    consultations,
    vitalExtras,
  ] = await Promise.all([
    client
      .from('medical_profiles')
      .select(
        'patient_id, blood_group, genotype, no_known_allergies, last_menstrual_period, gravida, para',
      )
      .eq('patient_id', patientId)
      .maybeSingle(),
    byPatient(
      'allergies',
      `${VOID}, allergen, reaction, severe, created_at, recorder:staff!recorded_by(full_name)`,
      'created_at',
    ),
    byPatient(
      'conditions',
      `${VOID}, name, status, created_at, recorder:staff!recorded_by(full_name)`,
      'created_at',
    ),
    byPatient(
      'patient_medications',
      `${VOID}, medicine, dose, route, how_often, days, doses, dose_price, status, created_at, author:staff!added_by(full_name)`,
      'created_at',
    ),
    byPatient(
      'medication_status_log',
      'id, medication_id, old_status, new_status, reason, changed_at, changer:staff!changed_by(full_name)',
      'changed_at',
    ),
    byPatient(
      'medications_given',
      `${VOID}, medication_id, medicine, dose, route, given_at, note, not_given_reason, giver:staff!given_by(full_name), signer:staff!signed_by(full_name)`,
      'given_at',
    ).limit(200),
    byPatient(
      'vital_signs',
      `${VOID}, systolic, diastolic, pulse, temperature_c, breathing_rate, spo2, weight_kg, height_cm, blood_glucose, glucose_unit, glucose_when, pain_score, recorded_at, recorder:staff!recorded_by(full_name), signer:staff!signed_by(full_name)`,
      'recorded_at',
    ).limit(100),
    byPatient(
      'nursing_notes',
      `${VOID}, title, note, created_at, author:staff!written_by(full_name)`,
      'created_at',
    ).limit(50),
    byPatient(
      'consultation_notes',
      `${VOID}, title, complaint, findings, assessment, plan, come_back_on, created_at, written_by, signed_by, author:staff!written_by(full_name), signer:staff!signed_by(full_name)`,
      'created_at',
    ).limit(30),
    byPatient(
      'vital_extras',
      `${VOID}, measure_id, name, unit, value, recorded_at, recorder:staff!recorded_by(full_name)`,
      'recorded_at',
    ).limit(60),
  ])

  // Any part that could not be read (no network): nothing, so a screen
  // keeps what it already shows instead of going empty.
  if (
    [
      profile,
      allergies,
      conditions,
      medications,
      statusChanges,
      doses,
      vitals,
      nursing,
      consultations,
    ].some((result) => result.error)
  )
    return null
  const list = <T>(result: { data: unknown }) => (result.data as T[] | null) ?? []
  return {
    profile: (profile.data as Profile | null) ?? null,
    allergies: list<Allergy>(allergies),
    conditions: list<Condition>(conditions),
    medications: list<Medication>(medications),
    statusChanges: list<StatusChange>(statusChanges),
    doses: list<DoseGiven>(doses),
    vitals: list<Vitals>(vitals),
    // Not part of the all-or-nothing check above: if this part is not set up
    // yet, the rest of the record still opens.
    vitalExtras: list<VitalExtra>(vitalExtras),
    nursingNotes: list<Note>(nursing),
    consultations: list<Consultation>(consultations),
  }
}

// ===== 3. Adding a line =====
// Each add sends the signed in person as the writer; the database refuses
// any other name.
// Correct a current medicine's name, dose and how often (Anthony,
// 2026-11-10). The database refuses it for a stopped or removed medicine.
export async function editMedication(
  client: SupabaseClient,
  id: number,
  values: { medicine: string; dose: string | null; how_often: string | null },
): Promise<string | null> {
  const { error, oldOpening } = await saveAndCheck(async () => {
    const { data, error } = await client
      .from('patient_medications')
      .update(values)
      .eq('id', id)
      .select('id')
    return { error, wrote: !error && (data?.length ?? 0) > 0 }
  })
  if (oldOpening) return OLD_OPENING
  if (error) {
    console.warn(`A medicine could not be edited: ${error.code}`)
    return error.code === '23514'
      ? 'A stopped medicine cannot be edited.'
      : 'It could not be saved. Check the internet and try again.'
  }
  return null
}

// The column holding when a line happened, for lines saved with no network.
const TIME_COLUMN: Partial<Record<VoidableTable, string>> = {
  medications_given: 'given_at',
  vital_signs: 'recorded_at',
  vital_extras: 'recorded_at',
  nursing_notes: 'created_at',
  consultation_notes: 'created_at',
}

export async function addLine(
  client: SupabaseClient,
  table: Exclude<VoidableTable, never> | 'medical_profiles',
  values: Record<string, unknown>,
): Promise<string | null> {
  // An insert that the double tap guard skips answers no error and no
  // row, and counts as written: the first one is in already.
  const { error, oldOpening } = await saveAndCheck(async () => {
    const { error } = await client.from(table).insert(values)
    return { error, wrote: !error }
  })
  // No network: the entry waits on this device, marked not sent, and goes
  // when the network is back (request 128, step 3: "show that it has not
  // saved. But let it save").
  if (isNetworkFailure(error) && table !== 'medical_profiles') {
    const { data } = await client.auth.getSession()
    const staffId = data.session?.user.id
    if (staffId) {
      // Sent later, so the time it happened is written now, from the
      // corrected clock (request 225), unless a time was given.
      const timeColumn = TIME_COLUMN[table]
      const timed =
        timeColumn && values[timeColumn] === undefined
          ? { ...values, [timeColumn]: serverNow().toISOString() }
          : values
      addToOutbox(staffId, {
        kind: 'record',
        label: ENTRY_WORDS[table] ?? 'Entry',
        patientId: Number(values.patient_id),
        table,
        values: timed,
      })
      return null
    }
  }
  if (error) {
    console.warn(`A line could not be added to ${table}: ${error.code}`)
    if (oldOpening) return OLD_OPENING
    return error.code === '23514'
      ? 'One of the values is outside the normal range. Check it and try again.'
      : 'That could not be saved. Try again.'
  }
  return null
}

export async function saveProfile(
  client: SupabaseClient,
  profile: Omit<Profile, 'patient_id'>,
  patientId: number,
  staffId: string,
  exists: boolean,
): Promise<string | null> {
  const values = { ...profile, updated_by: staffId }
  // Read back: an update the database may not make answers no row and no
  // error, which used to show as saved (request 248, 2026-11-25).
  // Read back, so an old opening is not reported as saved (2a).
  const { error, oldOpening } = await saveAndCheck(async () => {
    const { data, error } = exists
      ? await client
          .from('medical_profiles')
          .update(values)
          .eq('patient_id', patientId)
          .select('patient_id')
      : await client
          .from('medical_profiles')
          .insert({ ...values, patient_id: patientId })
          .select('patient_id')
    return { error, wrote: !error && (data?.length ?? 0) > 0 }
  })
  if (oldOpening) return OLD_OPENING
  if (error) {
    console.warn(`The profile for patient ${patientId} could not be saved: ${error.code}`)
    return 'That could not be saved. Try again.'
  }
  return null
}

// ===== 4. Voiding, and medicine status =====
export async function voidItem(
  client: SupabaseClient,
  table: VoidableTable,
  id: number,
  reason: string,
  staffId: string,
): Promise<string | null> {
  if (!reason.trim()) return 'Give a short reason.'
  const { error, oldOpening } = await saveAndCheck(async () => {
    const { data, error } = await client
      .from(table)
      .update({
        voided_at: serverNow().toISOString(),
        voided_by: staffId,
        void_reason: reason.trim(),
      })
      .eq('id', id)
      .select('id')
    return { error, wrote: !error && (data?.length ?? 0) > 0 }
  })
  if (oldOpening) return OLD_OPENING
  if (error) {
    console.warn(`${table} ${id} could not be voided: ${error.code}`)
    return 'That could not be voided. Try again.'
  }
  return null
}

export async function changeMedicationStatus(
  client: SupabaseClient,
  medicationId: number,
  status: MedicationStatus,
  reason: string,
): Promise<string | null> {
  // The database answers "not found, or this record is not open" for an old
  // opening; that counts as not written, and the screen sends the person
  // back to open the record again (2a).
  const { error, oldOpening } = await saveAndCheck(async () => {
    const { error } = await client.rpc('change_medication_status', {
      medication: medicationId,
      status,
      reason: reason.trim(),
    })
    const notOpen = (error?.message ?? '').includes('this record is not open')
    return { error: notOpen ? null : error, wrote: !error }
  })
  if (oldOpening) return OLD_OPENING
  if (error) {
    console.warn(`Medication ${medicationId} status could not be changed: ${error.code}`)
    return 'That could not be saved. Try again.'
  }
  return null
}

// A condition is marked resolved (or active again). No reason is asked:
// the change and its author go in the activity log.
export async function setConditionStatus(
  client: SupabaseClient,
  conditionId: number,
  status: 'active' | 'resolved',
): Promise<string | null> {
  const { error, oldOpening } = await saveAndCheck(async () => {
    const { data, error } = await client
      .from('conditions')
      .update({ status })
      .eq('id', conditionId)
      .select('id')
    return { error, wrote: !error && (data?.length ?? 0) > 0 }
  })
  if (oldOpening) return OLD_OPENING
  if (error) {
    console.warn(`Condition ${conditionId} status could not be changed: ${error.code}`)
    return 'That could not be saved. Try again.'
  }
  return null
}

// ===== 9. "Other" vital signs: my measures, and typing a new one =====
// Typed once, they stay on this person's own screen; when a second person
// types the same one it becomes standard for everybody (in the database).
export async function loadVitalMeasures(client: SupabaseClient): Promise<VitalMeasure[] | null> {
  const { data, error } = await client
    .from('vital_measures')
    .select('id, name, unit, standard')
    .order('name')
  if (error || !data) return null
  return data as unknown as VitalMeasure[]
}

// Returns the measure's number, or null when it could not be saved.
export async function saveVitalMeasure(
  client: SupabaseClient,
  name: string,
  unit: string | null,
): Promise<number | null> {
  const { data, error } = await client.rpc('use_vital_measure', { p_name: name, p_unit: unit })
  if (error || typeof data !== 'number') return null
  return data
}
