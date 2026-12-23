/*
 * The Admin Office's shapes, roles and accesses.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: hold any code that reads or writes.
 */

// ===== 1. Shapes =====
export type Access = {
  can_patients: boolean
  can_medical: boolean
  can_pharmacy: boolean
  can_lab: boolean
  can_announce: boolean
  can_admin: boolean
}

export type StaffRow = Access & {
  id: string
  full_name: string
  email: string
  role: string
  room_id: number | null
  is_active: boolean
  revoked_at: string | null
}

export type InviteRow = Access & {
  id: number
  email: string
  full_name: string
  role: string
  room_id: number | null
  created_at: string
  expires_at: string
  status: 'waiting' | 'accepted' | 'cancelled' | 'replaced'
}

export type RoomRow = { id: number; name: string; kind: string; is_active: boolean }

export type SessionRow = {
  staff_id: string
  started_at: string
  last_seen_at: string
  ended_at: string | null
}

export type LogRow = {
  id: number
  happened_at: string
  actor_id: string | null
  action: string
  table_name: string
  record_id: string
  patient_id: number | null
  changed_fields: string[] | null
  // When it was first saved on a device with no network; happened_at is
  // when it was uploaded (request 296). Null for an entry saved at once.
  saved_on_device_at?: string | null
  // The patient's number, when this admin may see patients.
  patient: { patient_number: string } | null
}

// ===== 2. Words for roles, access and room kinds =====
export const ROLES: [string, string][] = [
  ['front_desk', 'Front Desk'],
  ['doctor', 'Doctor'],
  ['nurse', 'Nurse'],
  ['matron', 'Matron'],
  ['pharmacy', 'Pharmacy'],
  ['laboratory', 'Laboratory'],
  ['admin', 'Admin'],
]

// The six ticks, in the demo's order and words.
export const ACCESS: [keyof Access, string][] = [
  ['can_patients', 'Register and find patients'],
  ['can_medical', 'Medical records'],
  ['can_pharmacy', 'Pharmacy'],
  ['can_lab', 'Laboratory'],
  ['can_announce', 'Post announcements'],
  ['can_admin', 'Admin: invite staff, rooms and activity log'],
]

export const ROOM_KINDS: [string, string][] = [
  ['consultation', 'Consultant room'],
  ['nursing', 'Nursing station'],
  ['matron', "Matron's office"],
  ['laboratory', 'Laboratory'],
  ['pharmacy', 'Pharmacy'],
  ['front_desk', 'Front desk'],
  // The admin's own room (2026-11-09, option A).
  ['office', 'Admin office'],
]

// The starting ticks for a role, the same as the database gives a new
// person (set_default_permissions). The admin can change each one.
export function accessForRole(role: string): Access {
  return {
    can_patients: true,
    can_medical: ['doctor', 'nurse', 'matron', 'admin'].includes(role),
    can_pharmacy: ['pharmacy', 'doctor', 'admin'].includes(role),
    can_lab: ['laboratory', 'doctor', 'admin'].includes(role),
    can_announce: ['admin', 'nurse', 'matron'].includes(role),
    can_admin: role === 'admin',
  }
}
