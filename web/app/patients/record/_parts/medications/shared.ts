/*
 * What the medicines and the doses given both need.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: call the database.
 */
'use client'

import { inputNow } from '@/lib/time/serverTime'
import type { SupabaseClient } from '@supabase/supabase-js'
import { type MedicalRecord } from '@/lib/record/record'

export type Props = {
  client: SupabaseClient
  staffId: string
  patientId: number
  record: MedicalRecord
  reload: () => void
}

// "now" in the form a time box expects, from the internet's time, not the
// device's clock (request 225).
export const localNow = inputNow
