/*
 * The births part's shared pieces: number buttons and small words.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: call the database.
 */
'use client'

import type { SupabaseClient } from '@supabase/supabase-js'
import { serverNow } from '@/lib/time/serverTime'
import { HOSPITAL_TIME_ZONE, hospitalDay } from '@/lib/time/zone'
import { type Range } from '../Observations'
import lineStyles from '../lines.module.css'
import chartStyles from '../chart.module.css'
import consultStyles from '../consultation/consultation.module.css'

export type Props = { client: SupabaseClient; patientId: number }

// ===== 1. Small helpers =====
export const today = () => hospitalDay(serverNow())
// The time now at the hospital, as HH:MM, for the time of birth.
export const timeNow = () =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: HOSPITAL_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(serverNow())

export const MONTHS: Range = { from: 0, to: 9, step: 1, start: '6', decimals: 0 }
export const WEEKS = [0, 1, 2, 3, 4]
export const DAYS = [0, 1, 2, 3, 4, 5, 6]
// A newborn's weight, picked from 0.5 to 6 kg, opening at 3.2.
export const BIRTH_WEIGHT: Range = { from: 0.5, to: 6, step: 0.1, start: '3.2', decimals: 1 }

export const sexWords = (sex: 'female' | 'male') => (sex === 'female' ? 'Girl' : 'Boy')

// Number buttons, one chosen (CLAUDE.md "Pick, never type": 8 or fewer).
export function NumberButtons({
  label,
  values,
  value,
  onChange,
}: {
  label: string
  values: number[]
  value: number
  onChange: (value: number) => void
}) {
  return (
    <div className={`${lineStyles.field} ${lineStyles.fieldWide}`}>
      <span className={consultStyles.pickLabel}>{label}</span>
      <div className={chartStyles.phrases} role="group" aria-label={label}>
        {values.map((number) => (
          <button
            key={number}
            type="button"
            className={chartStyles.phrase}
            aria-pressed={value === number}
            onClick={() => onChange(number)}
          >
            {number}
          </button>
        ))}
      </div>
    </div>
  )
}
