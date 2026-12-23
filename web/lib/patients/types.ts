/*
 * A patient's shapes.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: hold any code that runs.
 */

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
