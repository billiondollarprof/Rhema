/*
 * The medical record's shapes.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: hold any code that runs.
 */
import type { GlucoseUnit, GlucoseWhen } from './vitals'

// ===== 1. Shapes =====
type Voidable = {
  id: number
  voided_at: string | null
  void_reason: string | null
  voider: { full_name: string } | null
}

export type MedicationStatus = 'active' | 'suspended' | 'stopped'

export type Profile = {
  patient_id: number
  blood_group: string | null
  genotype: string | null
  no_known_allergies: boolean
  last_menstrual_period: string | null
  gravida: number | null
  para: number | null
}

export type Allergy = Voidable & {
  allergen: string
  reaction: string | null
  severe: boolean
  created_at: string
  recorder: { full_name: string } | null
}
export type Condition = Voidable & {
  name: string
  status: 'active' | 'resolved'
  created_at: string
  recorder: { full_name: string } | null
}
export type Medication = Voidable & {
  medicine: string
  dose: string | null
  // IV, IM, Oral... (request 224); older lines have none.
  route?: string | null
  how_often: string | null
  // The course (request 240, 2026-11-23): for how many days, how many doses,
  // and the price of one dose for the bill. Older lines have none.
  days?: number | null
  doses?: number | null
  dose_price?: number | null
  status: MedicationStatus
  created_at: string
  author: { full_name: string } | null
}
export type StatusChange = {
  id: number
  medication_id: number
  old_status: MedicationStatus | null
  new_status: MedicationStatus
  reason: string | null
  changed_at: string
  changer: { full_name: string } | null
}
export type DoseGiven = Voidable & {
  // The medicine's line in the chart; null for a dose not on the list.
  medication_id: number | null
  medicine: string
  // A dose that was due and not given, and why (request 219c); null when given.
  not_given_reason: string | null
  // IV, IM, Oral... and the nurse who signed (request 224).
  route?: string | null
  signer?: { full_name: string } | null
  dose: string | null
  given_at: string
  note: string | null
  giver: { full_name: string } | null
}
export type Vitals = Voidable & {
  systolic: number | null
  diastolic: number | null
  pulse: number | null
  temperature_c: number | null
  breathing_rate: number | null
  spo2: number | null
  weight_kg: number | null
  height_cm: number | null
  // Request 235 (2026-11-21): blood glucose with fasting or random and its
  // unit, and a pain score from 0 to 10.
  blood_glucose?: number | null
  glucose_unit?: GlucoseUnit | null
  glucose_when?: GlucoseWhen | null
  pain_score?: number | null
  recorded_at: string
  recorder: { full_name: string } | null
  // The nurse who took them, when another person typed (request 224).
  signer?: { full_name: string } | null
}
export type Note = Voidable & {
  // A short heading for the note (request 214, 2026-11-16); older notes have none.
  title: string | null
  note: string
  created_at: string
  author: { full_name: string } | null
}
export type Consultation = Voidable & {
  title: string | null
  complaint: string | null
  findings: string | null
  assessment: string | null
  plan: string | null
  // The day the doctor wants the patient back (request 317). Missing in a
  // device copy made before 2026-12-14.
  come_back_on?: string | null
  created_at: string
  author: { full_name: string } | null
  // The clinician who saw the patient (request 224).
  signer?: { full_name: string } | null
  // Who typed it and who it is signed by: only they void or correct it
  // (request 229). Missing in a device copy made before 2026-11-20.
  written_by?: string
  signed_by?: string | null
}

// An "Other" vital sign: a measure that has no box of its own (Anthony,
// 2026-11-11), such as blood sugar.
export type VitalExtra = Voidable & {
  measure_id: number
  name: string
  unit: string | null
  value: number
  recorded_at: string
  recorder: { full_name: string } | null
}

// A measure this person can type a reading for: their own, and the standard
// ones (a second person typed it, so everybody has it).
export type VitalMeasure = { id: number; name: string; unit: string | null; standard: boolean }

export type MedicalRecord = {
  profile: Profile | null
  allergies: Allergy[]
  conditions: Condition[]
  medications: Medication[]
  statusChanges: StatusChange[]
  doses: DoseGiven[]
  vitals: Vitals[]
  vitalExtras: VitalExtra[]
  nursingNotes: Note[]
  consultations: Consultation[]
}

// The tables a line can be voided in.
export type VoidableTable =
  | 'allergies'
  | 'conditions'
  | 'patient_medications'
  | 'medications_given'
  | 'vital_signs'
  | 'vital_extras'
  | 'nursing_notes'
  | 'consultation_notes'
  // The antenatal booking and the operation consent (request 170).
  | 'antenatal_tests'
  | 'previous_pregnancies'
  | 'operation_consents'
  // The consent to be filmed for social media (request 340).
  | 'media_consents'
  // The antenatal visit table (2026-11-16).
  | 'antenatal_visits'
