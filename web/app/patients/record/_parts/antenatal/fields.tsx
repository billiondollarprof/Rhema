/*
 * The antenatal card's shared pieces: a labelled box, pick or type, the
 * usual choices, and small words for dates and weights.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: call the database.
 */
'use client'

import { serverNow } from '@/lib/time/serverTime'
import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import styles from '../record.module.css'
import lineStyles from '../lines.module.css'
import { when, type Allergy, type DoseGiven, type Profile, type Vitals } from '@/lib/record/record'
import {
  saveBooking,
  type Booking,
  type Consent,
  type Pregnancy,
  type AntenatalTest,
} from '@/lib/record/antenatal'
import { type Range } from '../Observations'

export type Props = { client: SupabaseClient; staffId: string; patientId: number }
// The last menstrual period, from the profile, for the due date.
// The vital signs and the doses given come from the record already read, so
// the visit form can fill itself in (request 246).
// Since request 256 (2026-11-26) the profile, the allergies and the lab
// results come in too, so the visit shows everything in one place and
// nothing is typed twice; reloadRecord refreshes the page after gravida and
// para are saved to the profile.
export type SectionProps = Props & {
  lmp?: string | null
  vitals?: Vitals[]
  doses?: DoseGiven[]
  profile?: Profile | null
  allergies?: Allergy[]
  reloadRecord?: () => void
}

// Today, by the internet's clock (request 225).
export const today = () => serverNow().toISOString().slice(0, 10)
export const dateWords = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    : '-'
export const voidedOf = (line: AntenatalTest | Pregnancy | Consent) =>
  line.voided_at ? { reason: line.void_reason, by: line.voider?.full_name ?? null } : null
export const numberOrNull = (typed: string) => (typed.trim() === '' ? null : Number(typed))

// ===== 1. Small form helpers =====
export function Field({
  id,
  label,
  value,
  onChange,
  type = 'text',
  placeholder = '',
  max,
  invalid = false,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  type?: string
  placeholder?: string
  // The latest date that may be picked (today: nothing in the future).
  max?: string
  // A value the database would refuse: red (request 252).
  invalid?: boolean
}) {
  return (
    <div className={lineStyles.field}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        className={lineStyles.input}
        type={type}
        inputMode={type === 'number' ? 'numeric' : undefined}
        placeholder={placeholder}
        max={max}
        aria-invalid={invalid ? 'true' : undefined}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  )
}

// ===== Quick buttons with Other (CLAUDE.md "Pick, never type") =====
// Up to 8 choices as buttons; Other shows a box to type one that is
// missing (request 255, the matron's previous births).
export function PickOrType({
  id,
  label,
  options,
  value,
  onChange,
  maxLength,
}: {
  id: string
  label: string
  options: string[]
  value: string
  onChange: (value: string) => void
  maxLength: number
}) {
  // Other is open when asked for, or when what is saved is not on the list.
  const [typing, setTyping] = useState(Boolean(value) && !options.includes(value))
  return (
    <div className={`${lineStyles.field} ${lineStyles.fieldWide}`}>
      <span>{label}</span>
      <div className={lineStyles.chips} role="group" aria-label={label}>
        {options.map((option) => (
          <button
            key={option}
            type="button"
            className={lineStyles.chip}
            aria-pressed={!typing && value === option}
            onClick={() => {
              setTyping(false)
              onChange(value === option ? '' : option)
            }}
          >
            {option}
          </button>
        ))}
        <button
          type="button"
          className={lineStyles.chip}
          aria-pressed={typing}
          onClick={() => {
            setTyping(true)
            onChange('')
          }}
        >
          Other
        </button>
      </div>
      {typing ? (
        <input
          id={id}
          aria-label={`${label}, other`}
          className={lineStyles.input}
          autoFocus
          maxLength={maxLength}
          placeholder="Type it"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : null}
    </div>
  )
}

// "3.2" becomes "3.2 kg"; words typed with Other stay as typed.
export function weightWords(typed: string): string | null {
  const words = typed.trim()
  if (!words) return null
  return /^\d+(\.\d+)?$/.test(words) ? `${words} kg` : words.slice(0, 20)
}

// Counts and an age, picked (CLAUDE.md "Pick, never type", request 255).
export const COUNT: Range = { from: 0, to: 20, step: 1, start: '0', decimals: 0 }
export const KIN_AGE: Range = { from: 16, to: 100, step: 1, start: '30', decimals: 0 }

// The choices for a previous birth (request 255).
export const DURATIONS = ['Term', 'Preterm', 'Post-term']
export const DELIVERY_METHODS = [
  'SVD',
  'Caesarean section',
  'Assisted (vacuum or forceps)',
  'Breech delivery',
]
// A baby's weight at birth, picked from 0.5 to 6 kg, opening at 3.2.
export const BIRTH_WEIGHT: Range = { from: 0.5, to: 6, step: 0.1, start: '3.2', decimals: 1 }

// A whole number the database takes, or the words saying why not
// (request 248: a refused number used to say only "could not be saved").
export function wholeProblem(
  label: string,
  typed: string,
  min: number,
  max: number,
): string | null {
  if (typed.trim() === '') return null
  const value = Number(typed)
  if (!Number.isInteger(value) || value < min || value > max) {
    return `${label} must be a whole number from ${min} to ${max}.`
  }
  return null
}

export type PartProps = Props & { onDone: () => void }

// 2a. "Would you like your delivery to be documented?" (photos and video)
export function DocumentedBox({
  client,
  staffId,
  patientId,
  booking,
  onDone,
}: PartProps & { booking: Booking | null }) {
  const [problem, setProblem] = useState<string | null>(null)
  async function answer(yes: boolean) {
    const result = await saveBooking(
      client,
      patientId,
      staffId,
      {
        documented_delivery: yes,
        documented_answered_by: staffId,
        documented_answered_at: serverNow().toISOString(),
      },
      booking !== null,
    )
    setProblem(result)
    if (!result) onDone()
  }
  const answered = booking?.documented_delivery
  return (
    <div className={styles.form}>
      <b>Would you like your delivery to be documented (photos and video)?</b>
      <div className={lineStyles.chips} role="group" aria-label="Delivery documented">
        <button
          className={`${lineStyles.chip} ${lineStyles.bigChip}`}
          aria-pressed={answered === true}
          onClick={() => answer(true)}
        >
          Yes
        </button>
        <button
          className={`${lineStyles.chip} ${lineStyles.bigChip}`}
          aria-pressed={answered === false}
          onClick={() => answer(false)}
        >
          No
        </button>
      </div>
      {answered !== null && answered !== undefined && booking ? (
        <small className={styles.muted}>
          Answered {answered ? 'Yes' : 'No'}, recorded by {booking.answerer?.full_name ?? 'staff'},{' '}
          {when(booking.documented_answered_at ?? '')}
        </small>
      ) : (
        <small className={styles.muted}>Not asked yet.</small>
      )}
      {problem ? <p className={styles.error}>{problem}</p> : null}
    </div>
  )
}
