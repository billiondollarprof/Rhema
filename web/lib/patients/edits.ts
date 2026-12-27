/*
 * lib/patients/edits.ts: the 2 edits of a patient's name, date of birth and
 * sex, and the log of them.
 *
 * Why: Anthony, 2026-12-27 (request 373): "you cannot [edit] more than twice
 * after the first registration... only the lines that changed will show on the
 * log, how it was before and how it is now." The database counts the edits
 * and keeps the log (migration patient_details_two_edits). What is here works
 * out what changed on the form, and writes the log in words.
 *
 * Never: log a name, a date of birth or a sex to the console.
 */
import type { SupabaseClient } from '@supabase/supabase-js'

export const EDITS_ALLOWED = 2

// ===== 1. The three details =====
export type Major = {
  full_name: string
  date_of_birth: string | null
  sex: string | null
}
export type MajorKey = keyof Major
export const MAJOR_KEYS: MajorKey[] = ['full_name', 'date_of_birth', 'sex']

const LABELS: Record<MajorKey, string> = {
  full_name: 'Name',
  date_of_birth: 'Date of birth',
  sex: 'Sex',
}

// One changed line, in words: Name, how it was, how it is now.
export type ChangedLine = { label: string; was: string; became: string }

export function detailWords(key: MajorKey, value: string | null | undefined): string {
  if (!value) return 'Not recorded'
  if (key === 'date_of_birth') return new Date(`${value}T00:00:00`).toLocaleDateString('en-GB')
  if (key === 'sex') return value === 'female' ? 'Female' : 'Male'
  return value
}

// Which of the three the form changes. An empty one being filled in is not a
// change, the same as in the database.
export function changedKeys(before: Major, after: Major): MajorKey[] {
  // Extra spaces in a name are not a change: the form tidies them away.
  const plain = (value: string | null) => (value ?? '').trim().replace(/\s+/g, ' ')
  return MAJOR_KEYS.filter((key) => before[key] && plain(before[key]) !== plain(after[key]))
}

export function changedLines(was: Partial<Major>, became: Partial<Major>): ChangedLine[] {
  return MAJOR_KEYS.filter((key) => key in was).map((key) => ({
    label: LABELS[key],
    was: detailWords(key, was[key]),
    became: detailWords(key, became[key]),
  }))
}

// ===== 2. The log =====
export type DetailsLog = {
  registered_at: string
  registered_by: string | null
  registered_with: Major
  edits: {
    edit_no: number
    was: Partial<Major>
    became: Partial<Major>
    edited_at: string
    edited_by: string
  }[]
}

// Null when it could not be read, or this person may not read it.
export async function loadDetailsLog(
  client: SupabaseClient,
  patientId: number,
): Promise<DetailsLog | null> {
  const { data, error } = await client.rpc('patient_details_log', { patient: patientId })
  if (error) console.warn(`Log of patient ${patientId} not read: ${error.code}`)
  return (data as DetailsLog | null) ?? null
}

export function editsLeft(log: DetailsLog): number {
  return Math.max(0, EDITS_ALLOWED - log.edits.length)
}
