/*
 * lib/admin/admin.ts: everything the Admin screen reads and writes.
 *
 * Why: request 112 (Anthony, 2026-10-30). The admin invites staff, changes
 * a person's room or access, suspends, unsuspends or revokes them with
 * their own PIN, adds and renames rooms, and sees who signed in and what
 * they did today.
 *
 * Every change here goes through the database, which checks the admin and
 * the PIN itself (supabase/migrations/20261030120025_staff_invites.sql).
 * The screen only asks.
 *
 * Never: decide here who is an admin, or check a PIN here. Never put a
 * patient's name or details into an activity line; a line names the record.
 *
 * Its pieces are in types.ts and activity.ts (request 363, 2026-12-23).
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { type StaffRow, type InviteRow, type RoomRow, type Access } from './types'

// Kept reachable from here, so nobody who uses them had to change.
export {
  type Access,
  type StaffRow,
  type InviteRow,
  type RoomRow,
  type SessionRow,
  type LogRow,
  ROLES,
  ACCESS,
  ROOM_KINDS,
  accessForRole,
} from './types'
export {
  loadToday,
  ONLINE_WITHIN_MS,
  isOnline,
  loadLatestStretches,
  loadHistory,
  deviceNote,
  agoWords,
  fullLineWords,
  lineWords,
} from './activity'

// ===== 3. Reading =====
const STAFF_COLUMNS =
  'id, full_name, email, role, room_id, is_active, revoked_at, ' +
  'can_patients, can_medical, can_pharmacy, can_lab, can_announce, can_admin'

export async function listStaff(client: SupabaseClient): Promise<StaffRow[]> {
  const { data } = await client.from('staff').select(STAFF_COLUMNS).order('full_name')
  return (data as unknown as StaffRow[] | null) ?? []
}

export async function listInvites(client: SupabaseClient): Promise<InviteRow[]> {
  const { data } = await client
    .from('staff_invites')
    .select(
      'id, email, full_name, role, room_id, created_at, expires_at, status, ' +
        'can_patients, can_medical, can_pharmacy, can_lab, can_announce, can_admin',
    )
    .in('status', ['waiting', 'cancelled'])
    .order('created_at', { ascending: false })
    .limit(100)
  return (data as unknown as InviteRow[] | null) ?? []
}

export async function listRooms(client: SupabaseClient): Promise<RoomRow[]> {
  const { data } = await client.from('rooms').select('id, name, kind, is_active').order('name')
  return (data as RoomRow[] | null) ?? []
}

// ===== 4. Invitations =====
export type InviteForm = Access & {
  email: string
  full_name: string
  role: string
  room_id: number | null
}

// What the database answered, in words for the admin.
const INVITE_WORDS: Record<string, string> = {
  invited: '',
  already_sent: '',
  already_staff: 'This email already belongs to a staff member.',
  suspended: 'This person is suspended. Open them in Staff and tap Unsuspend instead.',
  already_invited: 'This email already has a waiting invitation.',
  still_waiting: 'This invitation is still waiting. It has not run out yet.',
  not_needed: 'This invitation was already used.',
}

// Returns null when it worked, or the words to show.
export async function inviteStaff(client: SupabaseClient, form: InviteForm) {
  const { data, error } = await client.rpc('invite_staff', {
    person_email: form.email,
    person_name: form.full_name,
    person_role: form.role,
    person_room: form.room_id,
    patients: form.can_patients,
    medical: form.can_medical,
    pharmacy: form.can_pharmacy,
    lab: form.can_lab,
    announce: form.can_announce,
    admin: form.can_admin,
  })
  if (error) return 'The invitation could not be saved. Check the internet and try again.'
  return INVITE_WORDS[data as string] || null
}

export async function sendInviteAgain(client: SupabaseClient, inviteId: number) {
  const { data, error } = await client.rpc('send_invite_again', { invite_id: inviteId })
  if (error) return 'It could not be sent again. Check the internet and try again.'
  return INVITE_WORDS[data as string] || null
}

// Emails the invitation (2026-11-07). The Worker checks, as this admin,
// that a waiting invitation exists for the email, then sends it through
// Resend. Returns null when the email went, or the words to show.
export async function emailInvite(client: SupabaseClient, email: string): Promise<string | null> {
  const { data } = await client.auth.getSession()
  const token = data.session?.access_token
  if (!token) return 'Please sign in again.'
  try {
    const response = await fetch('/api/invites/email', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    })
    if (response.ok) return null
  } catch {
    // No network: fall through to the words below.
  }
  return 'The invitation is saved, but the email did not go. Copy the link below and send it another way.'
}

// The link in the invitation: the sign in page with the email already
// typed in. The email rides after the #, so it never reaches a server log.
export function inviteLink(email: string): string {
  return `${window.location.origin}/sign-in/#email=${encodeURIComponent(email)}`
}

export type InviteState = 'waiting' | 'expired' | 'cancelled'

export function inviteState(invite: InviteRow): InviteState {
  if (invite.status === 'cancelled') return 'cancelled'
  return new Date(invite.expires_at).getTime() > Date.now() ? 'waiting' : 'expired'
}

// "Runs out in 71 hours", "Runs out in 40 minutes".
export function timeLeftWords(expiresAt: string): string {
  const minutes = Math.max(0, Math.round((new Date(expiresAt).getTime() - Date.now()) / 60000))
  if (minutes >= 120) return `Runs out in ${Math.floor(minutes / 60)} hours`
  if (minutes >= 60) return 'Runs out in 1 hour'
  return `Runs out in ${minutes} minutes`
}

// ===== 5. Changes that need the admin's PIN =====
// Answers: null when it worked, 'locked' when 5 wrong PINs locked the
// admin out (they must sign in again), or the words to show.
export type PinResult = null | 'locked' | string

function pinWords(answer: string): PinResult {
  if (answer === 'done' || answer === 'cancelled' || answer === 'already') return null
  if (answer === 'locked') return 'locked'
  if (answer === 'wrong_pin') return 'That PIN is not right. Try again.'
  if (answer === 'not_yourself') return 'You cannot change your own account here.'
  return 'That did not work. Try again.'
}

export async function changeAccess(
  client: SupabaseClient,
  person: string,
  change: 'suspend' | 'unsuspend' | 'revoke',
  pin: string,
): Promise<PinResult> {
  const { data, error } = await client.rpc('change_staff_access', { person, change, pin })
  if (error) {
    if (error.message.includes('last admin')) {
      return 'This is the last admin. Make somebody else an admin first.'
    }
    return 'That did not work. Check the internet and try again.'
  }
  return pinWords(data as string)
}

export async function cancelInvite(
  client: SupabaseClient,
  inviteId: number,
  pin: string,
): Promise<PinResult> {
  const { data, error } = await client.rpc('cancel_invite', { invite_id: inviteId, pin })
  if (error) return 'That did not work. Check the internet and try again.'
  return pinWords(data as string)
}

// ===== 6. A person's role, room and access =====
export async function saveStaff(
  client: SupabaseClient,
  id: string,
  change: Access & { role: string; room_id: number | null },
): Promise<string | null> {
  const { error } = await client
    .from('staff')
    .update({ ...change, can_logs: change.can_admin })
    .eq('id', id)
  if (!error) return null
  if (error.message.includes('last admin')) {
    return 'This is the last admin. Make somebody else an admin first.'
  }
  return 'The change could not be saved. Check the internet and try again.'
}

// ===== 7. Rooms =====
export async function addRoom(client: SupabaseClient, name: string, kind: string) {
  const { error } = await client.from('rooms').insert({ name: name.trim(), kind })
  if (!error) return null
  if (error.code === '23505') return 'A room with that name already exists.'
  return 'The room could not be added. Check the internet and try again.'
}

export async function renameRoom(client: SupabaseClient, id: number, name: string) {
  const { error } = await client.from('rooms').update({ name: name.trim() }).eq('id', id)
  if (!error) return null
  if (error.code === '23505') return 'A room with that name already exists.'
  return 'The new name could not be saved. Check the internet and try again.'
}

// ===== The three lists the Admin screen opens with =====
// One question for the screen and for lib/warm, so both keep the same thing.
export type AdminLists = { staff: StaffRow[]; invites: InviteRow[]; rooms: RoomRow[] }
export const ADMIN_KEY = 'admin-lists'
export async function loadAdminLists(client: SupabaseClient): Promise<AdminLists | null> {
  const [staff, invites, rooms] = await Promise.all([
    listStaff(client),
    listInvites(client),
    listRooms(client),
  ])
  // There is always at least one admin, so no staff at all means no answer.
  return staff.length ? { staff, invites, rooms } : null
}
