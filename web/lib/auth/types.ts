/*
 * The shapes of the signed in person.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: hold any code that runs.
 */
'use client'

import type { SupabaseClient } from '@supabase/supabase-js'
import { type DeviceAccount } from './device-accounts'

// ===== 1. Shapes =====
export type AuthStatus =
  'loading' | 'not-configured' | 'signed-out' | 'needs-pin' | 'confirm-email' | 'locked' | 'ready'

export type StaffMember = {
  id: string
  full_name: string
  role: string
  can_admin: boolean
  // Medical record access (doctors, nurses, the matron, the admin).
  can_medical: boolean
  // The Laboratory tick: may enter lab results (request 115).
  can_lab: boolean
  // The Pharmacy tick: may dispense (request 123).
  can_pharmacy: boolean
  // May send announcements to everybody (nurses and admins by default).
  can_announce: boolean
  room_id: number | null
  // The room the admin gave them, e.g. "Consultant Room 1". Null if none.
  room: { name: string; kind: string } | null
}

export type UnlockResult = 'ok' | 'wrong' | 'locked-out'

export type AuthState = {
  status: AuthStatus
  account: DeviceAccount | null
  staff: StaffMember | null
  // A short line for the sign in page, e.g. why somebody was signed out.
  notice: string | null
  client: SupabaseClient | null
  requestCode: (email: string) => Promise<string | null>
  verifyCode: (email: string, code: string) => Promise<string | null>
  setPin: (pin: string) => Promise<string | null>
  // Reads this person's staff row again (their room, their ticks), for
  // the refresh button and when the app comes back to the front.
  refreshStaff: () => Promise<void>
  unlock: (pin: string) => Promise<UnlockResult>
  // Forgot PIN on the lock screen: confirm with an email code, then a new PIN.
  forgotPin: () => void
  // Back from Forgot PIN to the PIN boxes (only when the PIN is not locked).
  cancelForgotPin: () => void
  // True while the PIN is locked after 5 wrong tries, so there is no going back.
  pinLocked: boolean
  lock: () => void
  switchTo: (id: string) => Promise<void>
  useAnotherAccount: () => void
  signOut: () => Promise<void>
}
