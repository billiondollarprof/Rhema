/*
 * Shared pieces of the antenatal visits: the choices, the due date, the
 * limits a number must fall in, and the words for a visit.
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
import { HOSPITAL_TIME_ZONE } from '@/lib/time/zone'
import { VitalPick, type Range } from '../Observations'
import { type Visit } from '@/lib/record/antenatal'

export type Props = {
  client: SupabaseClient
  staffId: string
  patientId: number
  onDone: () => void
}

export const dateWords = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    : '-'
// Today, by the internet's clock (request 225).
export const today = () => serverNow().toISOString().slice(0, 10)
export const inDays = (days: number) => {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return date.toISOString().slice(0, 10)
}
export const numberOrNull = (typed: string) => (typed.trim() === '' ? null : Number(typed))

// ===== 1. Small helpers =====
// A row of buttons to pick one (tap the chosen one again to clear it).
export function Choices({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: string[]
  value: string
  onChange: (value: string) => void
}) {
  return (
    <div className={`${lineStyles.field} ${lineStyles.fieldWide}`}>
      <span>{label}</span>
      <div className={lineStyles.chips} role="group" aria-label={label}>
        {options.map((option) => (
          <button
            key={option}
            type="button"
            className={lineStyles.chip}
            aria-pressed={value === option}
            onClick={() => onChange(value === option ? '' : option)}
          >
            {option}
          </button>
        ))}
      </div>
    </div>
  )
}

// The lists the card's numbers are picked from (request 246, 2026-11-24).
// Fundus: palpable from about 12 weeks, and in centimetres it is close to
// the weeks from 20 weeks on. Foetal heart: 110 to 160 is normal (NICE, and
// the Irish national guideline); the list runs 60 to 200 so a worrying one
// can still be written (60 is the lowest the database takes, request 248).
// "Other" types anything outside a list.
export const CARD_RANGES: Record<string, Range> = {
  fundal: { from: 12, to: 42, step: 1, start: '28', decimals: 0 },
  fhr: { from: 60, to: 200, step: 1, start: '140', decimals: 0 },
  hb: { from: 4, to: 18, step: 0.1, start: '11', decimals: 1 },
}

// A box with its label, holding one number list.
export function PickBox({
  id,
  label,
  range,
  value,
  onChange,
  invalid = false,
}: {
  id: string
  label: string
  range: Range
  value: string
  onChange: (value: string) => void
  // A value the database would refuse: red (request 252).
  invalid?: boolean
}) {
  return (
    <div className={lineStyles.field}>
      <label htmlFor={id}>{label}</label>
      <VitalPick id={id} range={range} value={value} onChange={onChange} invalid={invalid} />
    </div>
  )
}

// What the database takes for each number on the card (the checks on
// antenatal_visits). A number outside these, or a decimal where it takes a
// whole number, was refused with words that did not say which one
// (request 248, 2026-11-25). Now the form names it before saving.
const LIMITS: [keyof typeof EMPTY, string, number, number, boolean][] = [
  ['fundal', 'Height of fundus', 8, 45, true],
  ['fhr', 'Foetal heart rate', 60, 220, true],
  ['systolic', 'BP top', 40, 300, true],
  ['diastolic', 'BP bottom', 20, 200, true],
  ['pulse', 'Pulse', 20, 260, true],
  ['respiration', 'Respiration', 4, 80, true],
  ['weight', 'Weight', 20, 250, false],
  ['hb', 'Hb', 2, 25, false],
]

// The first number that the database would refuse: its box (shown red,
// request 252) and the words; null if none.
export function numberProblem(
  form: typeof EMPTY,
): { key: keyof typeof EMPTY; words: string } | null {
  for (const [key, label, min, max, whole] of LIMITS) {
    const typed = form[key].trim()
    if (typed === '') continue
    const value = Number(typed)
    if (Number.isNaN(value) || value < min || value > max) {
      return { key, words: `${label} must be between ${min} and ${max}.` }
    }
    if (whole && !Number.isInteger(value)) return { key, words: `${label} must be a whole number.` }
  }
  return null
}

// The day of a moment, in the hospital's time zone, such as 2026-11-24.
export const dayOf = (iso: string) =>
  new Date(iso).toLocaleDateString('en-CA', { timeZone: HOSPITAL_TIME_ZONE })

// ===== 2. The due date, from the last menstrual period =====
export function DueDate({ lmp }: { lmp: string | null }) {
  // Read once, when the screen opens.
  const [now] = useState(() => Date.now())
  if (!lmp) {
    return (
      <p className={styles.muted}>
        Add the last period (first day) in Blood group and profile to see the due date.
      </p>
    )
  }
  const start = new Date(lmp)
  const due = new Date(start)
  due.setDate(due.getDate() + 280)
  const days = Math.floor((now - start.getTime()) / (24 * 60 * 60 * 1000))
  const weeks = Math.floor(days / 7)
  return (
    <p>
      <b>Expected date of delivery: {dateWords(due.toISOString())}</b>
      <br />
      <span className={styles.muted}>
        {days >= 0 && days <= 300
          ? `Today she is ${weeks} weeks ${days % 7} days.`
          : 'Check the last period date.'}
      </span>
    </p>
  )
}

// ===== 3. The visits =====
export const visitWords = (visit: Visit) =>
  [
    visit.fundal_height !== null ? `Fundus ${visit.fundal_height} weeks` : '',
    [visit.presentation, visit.position].filter(Boolean).join(' '),
    visit.foetal_heart !== null ? `FHR ${visit.foetal_heart}` : '',
    visit.systolic !== null && visit.diastolic !== null
      ? `BP ${visit.systolic}/${visit.diastolic}`
      : '',
    visit.pulse !== null ? `Pulse ${visit.pulse}` : '',
    visit.respiration !== null ? `Resp ${visit.respiration}` : '',
    visit.weight_kg !== null ? `${visit.weight_kg} kg` : '',
    visit.hb !== null ? `Hb ${visit.hb}` : '',
    visit.urine_protein || visit.urine_sugar
      ? `Urine: protein ${visit.urine_protein ?? '-'}, sugar ${visit.urine_sugar ?? '-'}`
      : '',
    visit.oedema ? `Oedema ${visit.oedema}` : '',
  ]
    .filter(Boolean)
    .join(' · ')

export const EMPTY = {
  fundal: '',
  presentation: '',
  position: '',
  fhr: '',
  protein: '',
  sugar: '',
  systolic: '',
  diastolic: '',
  pulse: '',
  respiration: '',
  weight: '',
  hb: '',
  oedema: '',
  remark: '',
  returnOn: '',
}
