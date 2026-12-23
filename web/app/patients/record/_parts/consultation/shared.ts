/*
 * The consultation as data: when to come back, a new medicine, and the
 * visit it belongs to.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: call the database.
 */
'use client'

import type { SupabaseClient } from '@supabase/supabase-js'
import { type MedicalRecord } from '@/lib/record/record'
import { HOSPITAL_TIME_ZONE } from '@/lib/time/zone'
import { serverNow } from '@/lib/time/serverTime'

// "Comes back" (request 317): the day the doctor wants the patient back.
// The patient gets a reminder: the day before when it is 7 or more days
// away, else on the morning of the day. Today is the hospital's today.
export const COME_BACK: [string, number][] = [
  ['In 1 week', 7],
  ['In 2 weeks', 14],
  ['In 1 month', 30],
  ['In 3 months', 91],
]
const hospitalToday = () =>
  serverNow().toLocaleDateString('en-CA', { timeZone: HOSPITAL_TIME_ZONE })
export function afterDays(days: number): string {
  const day = new Date(`${hospitalToday()}T12:00:00Z`)
  day.setUTCDate(day.getUTCDate() + days)
  return day.toISOString().slice(0, 10)
}
export const comeBackWords = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })

export type Props = {
  client: SupabaseClient
  staffId: string
  patientId: number
  patientName: string
  record: MedicalRecord
  reload: () => void
  canWrite: boolean
  // The full page (request 224): the note fills the screen, with Seen by.
  fullPage?: boolean
  // The person signed in, with their room, for Seen by (request 225).
  me?: string
  // Prescription and Request lab inside the note (request 227d): a doctor
  // prescribes; anybody with medical record access requests a lab test.
  canPrescribe?: boolean
  canRequestLab?: boolean
}

// A medicine the doctor charts with the note.
export type NewMedicine = {
  name: string
  strength: string
  dose: string
  route: string
  howOften: string
}

export const voidedOf = (line: {
  voided_at: string | null
  void_reason: string | null
  voider: { full_name: string } | null
}) => (line.voided_at ? { reason: line.void_reason, by: line.voider?.full_name ?? null } : null)

// ===== 1. The patient's visit now, for Send to the nurses =====
export async function openVisitOf(
  client: SupabaseClient,
  patientId: number,
): Promise<{ id: number; room: string } | null> {
  const { data } = await client
    .from('queue_entries')
    .select('id, room:rooms(name)')
    .eq('patient_id', patientId)
    .neq('status', 'done')
    .order('created_at', { ascending: false })
    .limit(1)
  const row = (data as unknown as { id: number; room: { name: string } | null }[] | null)?.[0]
  return row ? { id: row.id, room: row.room?.name ?? '' } : null
}
