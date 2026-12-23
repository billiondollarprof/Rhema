/*
 * The words and choices the record uses.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: call the database.
 */
import { HOSPITAL_TIME_ZONE } from '../time/zone'
import { type MedicationStatus } from './types'

// What each kind of entry is called, for "Not sent yet" lines.
export const ENTRY_WORDS: Record<string, string> = {
  allergies: 'Allergy',
  conditions: 'Condition',
  patient_medications: 'Medicine',
  medications_given: 'Dose given',
  vital_signs: 'Vital signs',
  vital_extras: 'Other vital sign',
  nursing_notes: 'Nursing note',
  consultation_notes: 'Consultation note',
  antenatal_tests: 'Antenatal test',
  previous_pregnancies: 'Previous pregnancy',
  operation_consents: 'Operation consent',
  media_consents: 'Consent to video',
  antenatal_visits: 'Antenatal visit',
}

// ===== 5. Words and colours =====
export const MEDICATION_STATUS: Record<MedicationStatus, { label: string; colour: string }> = {
  active: { label: 'Active', colour: 'green' },
  suspended: { label: 'Suspended', colour: 'orange' },
  stopped: { label: 'Stopped', colour: 'red' },
}

// Correct is offered for 15 minutes after a note is written; after that,
// only Void (Anthony, 2026-11-19, request 227j: "in case the nurses are
// already working on it, you can't change it again... maybe 15 minutes").
export const CORRECT_MINUTES = 15
export function stillCorrectable(createdAt: string): boolean {
  return Date.now() - new Date(createdAt).getTime() < CORRECT_MINUTES * 60 * 1000
}

export const VOID_REASONS = [
  'Entered by mistake',
  'Wrong patient',
  'Wrong dose or value',
  'Duplicate',
]

export function when(isoTime: string): string {
  return new Date(isoTime).toLocaleString('en-GB', {
    timeZone: HOSPITAL_TIME_ZONE,
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}
