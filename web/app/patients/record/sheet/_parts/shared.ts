/*
 * What the two sheets both need: times and days as words.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: call the database.
 */
'use client'

import { HOSPITAL_TIME_ZONE } from '@/lib/time/zone'
import { inputNow } from '@/lib/time/serverTime'
import type { SupabaseClient } from '@supabase/supabase-js'
import { type MedicalRecord } from '@/lib/record/record'

// ===== 1. Small helpers =====
// "now" in the form a time box expects, from the internet's time, not the
// device's clock (request 225).
export const localNow = inputNow
const dayWords = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', {
    timeZone: HOSPITAL_TIME_ZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
export const timeWords = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-GB', {
    timeZone: HOSPITAL_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
  })

// Lines grouped by day, newest day first.
export function byDay<T>(lines: T[], when: (line: T) => string): [string, T[]][] {
  const days = new Map<string, T[]>()
  for (const line of lines) {
    const day = dayWords(when(line))
    days.set(day, [...(days.get(day) ?? []), line])
  }
  return [...days.entries()]
}

export type SheetProps = {
  client: SupabaseClient
  staffId: string
  patientId: number
  record: MedicalRecord
  // Who signs: the person signed in, and their room (request 225).
  me: string
  reload: () => void
}
