/*
 * lib/shifts/shifts.ts: shifts for everybody who is not an admin (request
 * 311): the questions the app asks the database, and the choices offered.
 *
 * Why: Anthony, 2026-12-11: "as long as the person is not admin, you should
 * ask them when is their session expiring... 30 minutes to their shift
 * expiry... a grace of 1 hour... a button to extend the shift and a button
 * to end the shift." The database decides everything that matters (who may
 * extend, allow, end or restart, and the PIN): migration 20261211124945.
 *
 * Never: decide here who may do what. A screen only shows the answer.
 * Never keep a PIN after it is sent.
 */
import type { SupabaseClient } from '@supabase/supabase-js'

// ===== 1. Shapes =====
export type OpenShift = {
  id: number
  startedAt: Date
  endsAt: Date
  // Extended and not yet allowed by the admin.
  extended: boolean
}

export type MyShift = {
  needsShift: boolean
  open: OpenShift | null
  // End shift must ask when the next shift starts (the pattern is not known).
  askNext: boolean
  // Their usual length in hours, once learned or approved.
  usualHours: number | null
}

// An extended shift waiting for the admin, for Home and the Staff list.
export type ExtendedShift = {
  id: number
  staffId: string
  name: string
  role: string
  startedAt: string
  endsAt: string
  why: 'extended' | 'back_early' | 'longer'
}

export type Suggestion = { staffId: string; name: string; hoursOn: number; hoursOff: number }

// null: it worked. 'locked': 5 wrong PINs. Otherwise the words to show.
export type ShiftResult = null | 'locked' | string

// ===== 2. The times offered (pick, never type) =====
// The last choice in every list is "Pick a date and time".
export const SHIFT_HOURS = [8, 12, 24, 48]
export const EXTEND_HOURS = [1, 2, 4, 6, 12]
export const NEXT_IN_HOURS = [12, 24, 48, 72]
export const HOURS_ON_CHOICES = [6, 8, 12, 24, 48]
export const HOURS_OFF_CHOICES = [12, 16, 24, 48, 72]

// The 30 minutes' warning and the 1 hour of grace, in milliseconds.
export const WARN_MS = 30 * 60 * 1000
export const GRACE_MS = 60 * 60 * 1000
// The shift window shows 5 minutes after sign in (Anthony: "maybe 5
// minutes later, that screen appears").
export const ASK_AFTER_MS = 5 * 60 * 1000

const HOUR = 60 * 60 * 1000
export const addHours = (from: Date, hours: number) => new Date(from.getTime() + hours * HOUR)

// "Fri 8:15 pm"
export function dayAndTime(when: Date): string {
  const day = when.toLocaleDateString('en-GB', { weekday: 'short' })
  const time = when.toLocaleTimeString('en-GB', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
  return `${day} ${time}`
}

// A date and time box (datetime-local) reads and writes local time
// "2026-12-11T20:15"; these turn it to and from a Date.
export function toTimeBox(when: Date): string {
  const two = (n: number) => String(n).padStart(2, '0')
  return `${when.getFullYear()}-${two(when.getMonth() + 1)}-${two(when.getDate())}T${two(when.getHours())}:${two(when.getMinutes())}`
}

export function fromTimeBox(value: string): Date | null {
  if (!value) return null
  const when = new Date(value)
  return Number.isNaN(when.getTime()) ? null : when
}

// "24 hours", "1 hour"
export const hoursWords = (hours: number) => `${hours} ${hours === 1 ? 'hour' : 'hours'}`

// "29:59" or "1:02:03"
export function countdown(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  const two = (n: number) => String(n).padStart(2, '0')
  return hours > 0 ? `${hours}:${two(minutes)}:${two(seconds)}` : `${minutes}:${two(seconds)}`
}

// ===== 3. My own shift =====
// null: nobody can say now (no network). The app then asks nothing.
// 'stopped': the database says this person is no longer active (the admin
// ended their shift), so the app signs them out.
export async function loadMyShift(client: SupabaseClient): Promise<MyShift | null | 'stopped'> {
  const { data, error } = await client.rpc('my_shift')
  if (error?.code === '42501') return 'stopped'
  if (error || !data || typeof data !== 'object' || Array.isArray(data)) return null
  const answer = data as {
    needs_shift?: boolean
    open?: { id: number; started_at: string; ends_at: string; extended: boolean } | null
    ask_next?: boolean
    usual_hours?: number | null
  }
  if (!answer.needs_shift)
    return { needsShift: false, open: null, askNext: false, usualHours: null }
  return {
    needsShift: true,
    open: answer.open
      ? {
          id: answer.open.id,
          startedAt: new Date(answer.open.started_at),
          endsAt: new Date(answer.open.ends_at),
          extended: Boolean(answer.open.extended),
        }
      : null,
    askNext: answer.ask_next !== false,
    usualHours: answer.usual_hours == null ? null : Number(answer.usual_hours),
  }
}

const TRY_AGAIN = 'That did not work. Check the internet and try again.'

export async function startShift(client: SupabaseClient, endsAt: Date): Promise<ShiftResult> {
  const { data, error } = await client.rpc('start_my_shift', { shift_ends: endsAt.toISOString() })
  if (error) return TRY_AGAIN
  if (data === 'started' || data === 'already' || data === 'not_needed') return null
  if (data === 'bad_time') return 'Pick an end at least 15 minutes from now, and within 4 days.'
  return TRY_AGAIN
}

export async function extendShift(
  client: SupabaseClient,
  endsAt: Date,
  pin: string,
): Promise<ShiftResult> {
  const { data, error } = await client.rpc('extend_my_shift', {
    shift_ends: endsAt.toISOString(),
    pin,
  })
  if (error) return TRY_AGAIN
  if (data === 'done' || data === 'too_soon') return null
  if (data === 'locked') return 'locked'
  if (data === 'wrong_pin') return 'That PIN is not right. Try again.'
  if (data === 'no_shift') return 'This shift has already ended.'
  if (data === 'bad_time') return 'Pick a later end, within 4 days.'
  return TRY_AGAIN
}

// how: 'end_shift' (the button), 'sign_out' (Sign out), 'time_up' (the
// grace ran out). Answers 'need_next' when End shift must say the next start.
export async function endShift(
  client: SupabaseClient,
  how: 'end_shift' | 'sign_out' | 'time_up',
  nextStart: Date | null,
): Promise<ShiftResult | 'need_next'> {
  const { data, error } = await client.rpc('end_my_shift', {
    how,
    next_start: nextStart ? nextStart.toISOString() : null,
  })
  if (error) return TRY_AGAIN
  if (data === 'done' || data === 'no_shift') return null
  if (data === 'need_next') return 'need_next'
  if (data === 'bad_time') return 'Pick a next start in the next 14 days.'
  return TRY_AGAIN
}

// ===== 4. The admin and the matron =====
export async function loadExtendedShifts(client: SupabaseClient): Promise<ExtendedShift[]> {
  // A shift over 1 hour past its end has closed itself (the database).
  const graceStart = new Date(Date.now() - GRACE_MS).toISOString()
  const { data } = await client
    .from('staff_shifts')
    .select(
      'id, staff_id, started_at, ends_at, extended_why, person:staff!staff_shifts_staff_id_fkey(full_name, role)',
    )
    .is('ended_at', null)
    .is('decision', null)
    .not('extended_at', 'is', null)
    .gt('ends_at', graceStart)
    .order('extended_at', { ascending: false })
  type Row = {
    id: number
    staff_id: string
    started_at: string
    ends_at: string
    extended_why: ExtendedShift['why']
    person: { full_name: string; role: string } | null
  }
  return ((data ?? []) as unknown as Row[]).map((row) => ({
    id: row.id,
    staffId: row.staff_id,
    name: row.person?.full_name ?? 'A staff member',
    role: row.person?.role ?? '',
    startedAt: row.started_at,
    endsAt: row.ends_at,
    why: row.extended_why,
  }))
}

// The words for why a shift counts as extended.
export const EXTENDED_WHY: Record<ExtendedShift['why'], string> = {
  extended: 'Pressed Extend shift',
  back_early: 'Back before their rest was over',
  longer: 'Chose a longer shift than usual',
}

function pinAnswer(data: unknown): ShiftResult {
  // Already decided, or closed by somebody else: nothing left to do.
  if (data === 'done' || data === 'already' || data === 'no_shift' || data === 'not_extended') {
    return null
  }
  if (data === 'locked') return 'locked'
  if (data === 'wrong_pin') return 'That PIN is not right. Try again.'
  if (data === 'not_yourself') return 'You cannot decide your own shift.'
  return TRY_AGAIN
}

export async function decideShift(
  client: SupabaseClient,
  shiftId: number,
  choice: 'allow' | 'end',
  pin: string,
): Promise<ShiftResult> {
  const { data, error } = await client.rpc('decide_shift', { shift_id: shiftId, choice, pin })
  if (error) return TRY_AGAIN
  return pinAnswer(data)
}

export async function restartAfterShift(
  client: SupabaseClient,
  person: string,
  pin: string,
): Promise<ShiftResult> {
  const { data, error } = await client.rpc('restart_after_shift', { person, pin })
  if (error) return TRY_AGAIN
  return pinAnswer(data)
}

export async function loadSuggestions(client: SupabaseClient): Promise<Suggestion[]> {
  const { data, error } = await client.rpc('shift_suggestions')
  if (error || !Array.isArray(data)) return []
  return (
    data as { staff_id: string; full_name: string; hours_on: number; hours_off: number }[]
  ).map((row) => ({
    staffId: row.staff_id,
    name: row.full_name,
    hoursOn: Number(row.hours_on),
    hoursOff: Number(row.hours_off),
  }))
}

export async function approvePattern(
  client: SupabaseClient,
  person: string,
  hoursOn: number,
  hoursOff: number,
): Promise<string | null> {
  const { data, error } = await client.rpc('approve_shift_pattern', {
    person,
    work_hours: hoursOn,
    rest_hours: hoursOff,
  })
  if (error || (data !== 'done' && data !== 'not_shift_staff')) return TRY_AGAIN
  return null
}

// ===== 5. Sign out asks first, while a shift is open =====
// The shift gate (components/shifts/ShiftGate) puts its question here; the
// menu's Sign out calls askBeforeSignOut(). No gate (an admin, no shift):
// it answers false and the menu signs out as before.
let signOutAsker: (() => boolean) | null = null

export function setSignOutAsker(asker: (() => boolean) | null) {
  signOutAsker = asker
}

export function askBeforeSignOut(): boolean {
  return signOutAsker ? signOutAsker() : false
}

// ===== 6. Who the admin stopped at the end of a shift =====
// Asked on its own, so the staff list still loads if this ever fails.
export async function loadStoppedStaff(client: SupabaseClient): Promise<Record<string, string>> {
  const { data, error } = await client
    .from('staff')
    .select('id, shift_stopped_at')
    .not('shift_stopped_at', 'is', null)
    .eq('is_active', false)
  if (error || !data) return {}
  const stopped: Record<string, string> = {}
  for (const row of data as { id: string; shift_stopped_at: string }[]) {
    stopped[row.id] = row.shift_stopped_at
  }
  return stopped
}
