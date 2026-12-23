/*
 * The vital signs as data: which there are, their usual ranges, and reading
 * what was typed.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: call the database.
 */
'use client'

import { type Vitals } from '@/lib/record/record'
import { type GlucoseUnit, type GlucoseWhen } from '@/lib/record/vitals'

// ===== 1. Vital signs =====
// Each box: the column it fills, its label, and its unit.
export const READINGS: { key: keyof Vitals; label: string; unit: string }[] = [
  { key: 'temperature_c', label: 'Temperature', unit: ' °C' },
  { key: 'pulse', label: 'Pulse', unit: ' bpm' },
  { key: 'breathing_rate', label: 'Breathing', unit: '/min' },
  { key: 'spo2', label: 'Oxygen (SpO2)', unit: '%' },
  { key: 'weight_kg', label: 'Weight', unit: ' kg' },
  { key: 'height_cm', label: 'Height', unit: ' cm' },
]

// ===== 1a. The numbers each box offers, and where its list opens =====
// Anthony, 2026-11-16 (request 212): "pickers + Other on each of the box, so
// they can pick from options without typing." The list opens at the usual
// value; Other types anything outside the list.
export type Range = { from: number; to: number; step: number; start: string; decimals: number }
export const RANGES: Record<string, Range> = {
  systolic: { from: 60, to: 250, step: 2, start: '120', decimals: 0 },
  diastolic: { from: 30, to: 150, step: 2, start: '80', decimals: 0 },
  temperature_c: { from: 34, to: 42, step: 0.1, start: '36.8', decimals: 1 },
  pulse: { from: 30, to: 200, step: 1, start: '76', decimals: 0 },
  breathing_rate: { from: 8, to: 60, step: 1, start: '16', decimals: 0 },
  spo2: { from: 70, to: 100, step: 1, start: '98', decimals: 0 },
  weight_kg: { from: 1, to: 200, step: 0.5, start: '65', decimals: 1 },
  height_cm: { from: 40, to: 220, step: 1, start: '165', decimals: 0 },
  // Request 235 (2026-11-21): pain 0 to 10, and blood glucose in either unit.
  pain_score: { from: 0, to: 10, step: 1, start: '0', decimals: 0 },
  glucose_mmol: { from: 2, to: 33, step: 0.1, start: '5.5', decimals: 1 },
  glucose_mg: { from: 36, to: 600, step: 1, start: '100', decimals: 0 },
}

// ===== 1b. Blood glucose: fasting or random, the unit, then the result =====
// The director, 2026-11-21: "when you click it, it should show whether... the
// patient... is fasting... or random. And the result." The UK unit (mmol/L)
// is chosen first; mg/dL is one tap away.
export type Glucose = { value: string; unit: GlucoseUnit; when: GlucoseWhen | null }
export const EMPTY_GLUCOSE: Glucose = { value: '', unit: 'mmol/L', when: null }

// What is wrong with a glucose, or the three values to save (none when empty).
export function readGlucose(glucose: Glucose):
  | { problem: string }
  | {
      values: { blood_glucose: number; glucose_unit: GlucoseUnit; glucose_when: GlucoseWhen } | null
    } {
  const typed = glucose.value.trim()
  if (!typed) return { values: null }
  const value = Number(typed.replace(',', '.'))
  if (Number.isNaN(value)) return { problem: 'Use numbers only.' }
  if (!glucose.when) return { problem: 'Choose fasting or random for the blood glucose.' }
  return {
    values: { blood_glucose: value, glucose_unit: glucose.unit, glucose_when: glucose.when },
  }
}

// "36.8", "65" (not "65.0"), and so on, from the lowest to the highest.
export function numbersOf(range: Range): string[] {
  const found: string[] = []
  const count = Math.round((range.to - range.from) / range.step)
  for (let at = 0; at <= count; at++) {
    const value = range.from + at * range.step
    found.push(String(Number(value.toFixed(range.decimals))))
  }
  return found
}
