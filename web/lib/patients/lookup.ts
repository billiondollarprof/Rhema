/*
 * Finding one patient again: by number, or the one just registered.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: change anything: it only reads.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { isNetworkFailure } from '../offline/outbox'
import { readCopy } from '../offline/patientCopy'
import { type PatientResult, CARD_COLUMNS, type PatientCard } from './types'
import { myId, offline } from './shared'

// Add "last seen" and "in the hospital now" to a list of patients.
export async function withVisits(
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

export async function justRegistered(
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
