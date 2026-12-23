/*
 * One set of vital signs, as words.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: change anything: it only shows.
 */
'use client'

import lineStyles from '../lines.module.css'
import { type Vitals } from '@/lib/record/record'
import { bmiOf, bmiWords, glucoseWords } from '@/lib/record/vitals'
import { READINGS } from './readings'

export function VitalsReadings({ vitals }: { vitals: Vitals }) {
  const shown: [string, string][] = []
  // Blood glucose first (request 235: "one of the first things").
  const glucose = glucoseWords(
    vitals.blood_glucose ?? null,
    vitals.glucose_unit ?? null,
    vitals.glucose_when ?? null,
  )
  if (glucose) shown.push(['Blood glucose', glucose.replace(/ glucose/, '')])
  if (vitals.systolic !== null || vitals.diastolic !== null) {
    shown.push(['Blood pressure', `${vitals.systolic ?? '?'}/${vitals.diastolic ?? '?'} mmHg`])
  }
  for (const reading of READINGS) {
    const value = vitals[reading.key]
    if (value !== null && value !== undefined)
      shown.push([reading.label, `${value}${reading.unit}`])
  }
  if (vitals.pain_score !== null && vitals.pain_score !== undefined)
    shown.push(['Pain', `${vitals.pain_score} of 10`])
  const bmi = bmiWords(bmiOf(vitals.weight_kg, vitals.height_cm))
  if (bmi) shown.push(['BMI', bmi.replace('BMI ', '')])
  return (
    <dl className={lineStyles.readings}>
      {shown.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}
