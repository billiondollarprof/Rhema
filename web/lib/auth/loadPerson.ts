/*
 * Reading the signed in person, and whether they have a PIN.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: decide what a person may do: the database does.
 */
'use client'

import type { SupabaseClient } from '@supabase/supabase-js'
import { isNetworkFailure } from '@/lib/offline/outbox'
import { type StaffMember } from './types'

// ===== 2. Small database questions =====
// 'offline': the network failed, so nobody can say (request 224). null: the
// database answered, and this person is not active staff.
export async function loadStaff(
  client: SupabaseClient,
  id: string,
): Promise<StaffMember | null | 'offline'> {
  const { data, error } = await client
    .from('staff')
    .select(
      'id, full_name, role, can_admin, can_medical, can_lab, can_pharmacy, can_announce, room_id, room:rooms(name, kind)',
    )
    .eq('id', id)
    .maybeSingle()
  if (error && isNetworkFailure(error)) return 'offline'
  return (data as StaffMember | null) ?? null
}

// The PIN's state: 'none' (no PIN yet), 'set', or 'locked' (5 wrong tries).
export type PinState = 'none' | 'set' | 'locked'
export async function pinState(client: SupabaseClient): Promise<PinState | 'offline'> {
  const { data, error } = await client.rpc('my_pin_state')
  if (error && isNetworkFailure(error)) return 'offline'
  return data === 'set' || data === 'locked' ? data : 'none'
}
