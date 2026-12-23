/*
 * The activity log: reading it, and turning a line into plain words.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: name a patient, a diagnosis or a phone.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { HOSPITAL_TIME_ZONE } from '../time/zone'
import { type SessionRow, type LogRow } from './types'

// Today, from midnight on this device's clock.
function startOfToday(): string {
  const midnight = new Date()
  midnight.setHours(0, 0, 0, 0)
  return midnight.toISOString()
}

export async function loadToday(
  client: SupabaseClient,
): Promise<{ sessions: SessionRow[]; lines: LogRow[] }> {
  const since = startOfToday()
  const [sessions, lines] = await Promise.all([
    client
      .from('staff_sessions')
      .select('staff_id, started_at, last_seen_at, ended_at')
      .or(`started_at.gte.${since},last_seen_at.gte.${since}`)
      .order('started_at'),
    client
      .from('activity_log')
      .select(
        'id, happened_at, actor_id, action, table_name, record_id, patient_id, changed_fields, saved_on_device_at, ' +
          'patient:patients(patient_number)',
      )
      .gte('happened_at', since)
      .order('happened_at', { ascending: false })
      .limit(1000),
  ])
  return {
    sessions: (sessions.data as SessionRow[] | null) ?? [],
    lines: (lines.data as LogRow[] | null) ?? [],
  }
}

// ===== 3b. Who is online, and one person's whole history =====
// The app says "seen" every 3 minutes, so 5 minutes of quiet means offline
// (Anthony, 2026-11-30: "who is online and who is offline, and when they
// are seen last").
export const ONLINE_WITHIN_MS = 5 * 60 * 1000

export function isOnline(stretch: SessionRow | undefined, now = Date.now()): boolean {
  return (
    !!stretch &&
    !stretch.ended_at &&
    now - new Date(stretch.last_seen_at).getTime() < ONLINE_WITHIN_MS
  )
}

// Anyone not in the newest 600 stretches, looked up one by one and kept for
// 10 minutes: they have not been in lately, so their answer does not move
// (and if they come back, they are in the newest 600 again).
const OLDER_KEPT_MS = 10 * 60_000
const older = new Map<string, { stretch: SessionRow | null; at: number }>()

// The latest stretch of every staff member, keyed by their id.
// Fixed 2026-12-08 (request 302): it read only the newest 600 stretches, and
// a new stretch starts at every sign in, unlock and return after 10 minutes,
// so in a busy week anybody not in for a few days dropped out and showed
// "Not signed in yet". Now everybody named in staffIds is always found.
export async function loadLatestStretches(
  client: SupabaseClient,
  staffIds: string[] = [],
): Promise<Record<string, SessionRow>> {
  const { data } = await client
    .from('staff_sessions')
    .select('staff_id, started_at, last_seen_at, ended_at')
    .order('started_at', { ascending: false })
    .limit(600)
  const latest: Record<string, SessionRow> = {}
  for (const stretch of (data as SessionRow[] | null) ?? []) {
    if (!latest[stretch.staff_id]) latest[stretch.staff_id] = stretch
  }
  const missing = staffIds.filter((id) => {
    if (latest[id]) return false
    const kept = older.get(id)
    return !kept || Date.now() - kept.at > OLDER_KEPT_MS
  })
  await Promise.all(
    missing.map(async (id) => {
      const { data: one, error } = await client
        .from('staff_sessions')
        .select('staff_id, started_at, last_seen_at, ended_at')
        .eq('staff_id', id)
        .order('started_at', { ascending: false })
        .limit(1)
      // A failed look up is tried again next time, never kept as "never".
      if (!error)
        older.set(id, { stretch: (one as SessionRow[] | null)?.[0] ?? null, at: Date.now() })
    }),
  )
  for (const id of staffIds) {
    const kept = older.get(id)
    if (!latest[id] && kept?.stretch) latest[id] = kept.stretch
  }
  return latest
}

// One person's activity, newest first. Asks for one more than it shows, so
// the screen knows whether there is more to load.
export async function loadHistory(
  client: SupabaseClient,
  staffId: string,
  count: number,
): Promise<{ lines: LogRow[]; more: boolean; stretches: SessionRow[] }> {
  const [lines, stretches] = await Promise.all([
    client
      .from('activity_log')
      .select(
        'id, happened_at, actor_id, action, table_name, record_id, patient_id, changed_fields, saved_on_device_at, ' +
          'patient:patients(patient_number)',
      )
      .eq('actor_id', staffId)
      .order('happened_at', { ascending: false })
      .limit(count + 1),
    client
      .from('staff_sessions')
      .select('staff_id, started_at, last_seen_at, ended_at')
      .eq('staff_id', staffId)
      .order('started_at', { ascending: false })
      .limit(300),
  ])
  const all = (lines.data as LogRow[] | null) ?? []
  return {
    lines: all.slice(0, count),
    more: all.length > count,
    stretches: (stretches.data as SessionRow[] | null) ?? [],
  }
}

// ===== 8. The activity log in plain words =====
// What a line says, e.g. "Updated patient RMC-0012: phone, address".
// It names the record, never the person in it.
const THINGS: Record<string, string> = {
  families: 'a family',
  queue_entries: 'a queue entry',
  medical_profiles: 'a medical record',
  allergies: 'an allergy',
  conditions: 'a condition',
  patient_medications: 'a medication',
  medications_given: 'a dose given',
  vital_signs: 'vital signs',
  nursing_notes: 'a nursing note',
  consultation_notes: 'a consultation note',
  push_devices: 'call alerts on a device',
  staff: 'a staff member',
  staff_invites: 'an invitation',
  rooms: 'a room',
}

// "10:02", or "Mon 7 Dec, 10:02" when it is not the day it was uploaded,
// on the hospital's clock.
function deviceTime(saved: string, uploaded: string): string {
  const day = (when: string) =>
    new Date(when).toLocaleDateString('en-GB', {
      timeZone: HOSPITAL_TIME_ZONE,
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    })
  const time = (when: string) =>
    new Date(when).toLocaleTimeString('en-GB', {
      timeZone: HOSPITAL_TIME_ZONE,
      hour: '2-digit',
      minute: '2-digit',
    })
  return day(saved) === day(uploaded) ? time(saved) : `${day(saved)}, ${time(saved)}`
}

// Request 296, then 300: an entry saved with no network keeps when it was
// saved on the device and when it was uploaded. The line itself reads as a
// normal save; these words show only when the line is tapped open.
export function deviceNote(line: LogRow): string | null {
  if (!line.saved_on_device_at) return null
  const saved = deviceTime(line.saved_on_device_at, line.happened_at)
  const uploaded = deviceTime(line.happened_at, line.happened_at)
  return `Saved on the device at ${saved} with no network. Uploaded at ${uploaded}.`
}

// Requests 299 and 300: how long ago, short ("6 hrs, 20 mins ago"). Never
// seconds: 1 min at least. Hours keep their minutes, days keep their hours;
// weeks, months and years stand alone ("1 week ago", never "1 week, 2 days").
export function agoWords(when: string, now = Date.now()): string {
  const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
  const minutes = Math.max(1, Math.floor((now - new Date(when).getTime()) / 60_000))
  if (minutes < 60) return `${count(minutes, 'min')} ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) {
    const left = minutes % 60
    return left ? `${count(hours, 'hr')}, ${count(left, 'min')} ago` : `${count(hours, 'hr')} ago`
  }
  const days = Math.floor(hours / 24)
  if (days < 7) {
    const left = hours % 24
    return left ? `${count(days, 'day')}, ${count(left, 'hr')} ago` : `${count(days, 'day')} ago`
  }
  if (days < 30) return `${count(Math.floor(days / 7), 'week')} ago`
  if (days < 365) return `${count(Math.floor(days / 30), 'month')} ago`
  return `${count(Math.floor(days / 365), 'year')} ago`
}

// Request 300: the whole line, for when it is tapped open. The device and
// upload times come at the end of a line saved with no network.
export function fullLineWords(line: LogRow): string {
  const note = deviceNote(line)
  return note ? `${lineWords(line)}. ${note}` : lineWords(line)
}

export function lineWords(line: LogRow): string {
  const patient = line.patient
    ? `patient ${line.patient.patient_number}`
    : line.patient_id
      ? `patient ${line.patient_id}`
      : ''
  const fields = (line.changed_fields ?? []).map((field) => field.replace(/_/g, ' '))
  const what = fields.length ? `: ${fields.join(', ')}` : ''

  if (line.table_name === 'attention_calls') return 'Called for attention'
  // Request 217a: the admin downloaded the hospital's data.
  if (line.action === 'export') return 'Downloaded all the hospital data'
  // Request 224: the copy kept for no network, and openings from it.
  // The app makes this copy by itself; the person did nothing, so the line
  // says the app did it (Anthony, 2026-12-08, request 296).
  if (line.table_name === 'record_openings' && line.action === 'offline_copy')
    return `The app downloaded the record of ${patient} to their device, so it opens without network`
  if (line.table_name === 'record_openings' && line.action === 'offline_view')
    return `Opened the record of ${patient} with no network (device copy)`
  if (line.table_name === 'record_openings') return `Opened the medical record of ${patient}`
  if (line.table_name === 'patients') {
    return line.action === 'insert' ? `Registered ${patient}` : `Updated ${patient}${what}`
  }
  const thing = THINGS[line.table_name] ?? line.table_name.replace(/_/g, ' ')
  const forWhom = patient ? ` for ${patient}` : ''
  return line.action === 'insert' ? `Added ${thing}${forWhom}` : `Updated ${thing}${forWhom}${what}`
}
