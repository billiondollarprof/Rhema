/*
 * The vital signs sheet, day by day.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: read or save a record outside the database rules.
 */
'use client'

import { useState } from 'react'
import styles from '../sheet.module.css'
import { addLine } from '@/lib/record/record'
import { vitalsProblem } from '@/lib/record/vitals'
import { useDraft } from '@/lib/drafts/drafts'
import { type SheetProps, byDay, timeWords } from './shared'

// ===== 4. The vital signs sheet =====
// The same: headings, the new line, then every reading, newest first, so a
// change from yesterday to today shows at a glance.
export function VitalsSheet({ client, staffId, patientId, record, me, reload }: SheetProps) {
  const empty: Record<string, string> = {}
  const [values, setValues] = useState(empty)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  // The box holding a value the database would refuse, shown red (252).
  const [wrongKey, setWrongKey] = useState<string | null>(null)
  const KEYS = [
    'temperature_c',
    'pulse',
    'breathing_rate',
    'systolic',
    'diastolic',
    'spo2',
    'pain_score',
  ]
  // Unsaved readings, kept 30 minutes on this device (request 227j).
  const draft = useDraft({
    staffId,
    name: `sheet-vitals-${patientId}`,
    value: values,
    isEmpty: (typed) => Object.values(typed).every((one) => !String(one).trim()),
    restore: setValues,
  })

  async function save() {
    const numbers: Record<string, number> = {}
    for (const key of KEYS) {
      const typed = (values[key] ?? '').trim()
      if (!typed) continue
      const number = Number(typed.replace(',', '.'))
      if (Number.isNaN(number)) {
        setProblem('Type numbers only, like 36.5.')
        return
      }
      numbers[key] = number
    }
    // Blood glucose (request 235): the number, fasting or random, the unit.
    const sugar = (values.glucose ?? '').trim()
    const glucose: Record<string, string | number> = {}
    if (sugar) {
      const number = Number(sugar.replace(',', '.'))
      if (Number.isNaN(number)) {
        setProblem('Type numbers only, like 5.4.')
        return
      }
      if (!values.glucose_when) {
        setProblem('Choose fasting or random for the blood glucose.')
        return
      }
      glucose.blood_glucose = number
      glucose.glucose_when = values.glucose_when
      glucose.glucose_unit = values.glucose_unit || 'mmol/L'
    }
    if (Object.keys(numbers).length === 0 && !sugar) {
      setProblem('Type at least one reading.')
      return
    }
    // A number the database would refuse is named first (request 248).
    const wrong = vitalsProblem(numbers)
    setWrongKey(wrong?.key ?? null)
    if (wrong) {
      setProblem(wrong.words)
      return
    }
    setBusy(true)
    setProblem(null)
    // Who and when: the person signed in, and the database's clock (225).
    const result = await addLine(client, 'vital_signs', {
      patient_id: patientId,
      ...numbers,
      ...glucose,
      recorded_by: staffId,
    })
    setBusy(false)
    if (result) {
      setProblem(result)
      return
    }
    setValues(empty)
    draft.clear()
    reload()
  }

  const rows = record.vitals.filter((vitals) => !vitals.voided_at)
  // example: shown greyed as "e.g. 36.5"; words (Top, Bottom) as they are.
  const box = (key: string, label: string, example: string) => (
    <input
      id={`vital-${key}`}
      aria-label={label}
      className={styles.input}
      inputMode="decimal"
      placeholder={/\d/.test(example) ? `e.g. ${example}` : example}
      aria-invalid={wrongKey === key ? 'true' : undefined}
      value={values[key] ?? ''}
      onChange={(event) => {
        // Changing the red box takes the red off; it is checked again on Save.
        if (wrongKey === key) setWrongKey(null)
        setValues({ ...values, [key]: event.target.value.replace(/[^\d.,]/g, '') })
      }}
    />
  )
  const cell = (key: string, label: string, example: string) => (
    <div className={styles.cell}>
      <span className={styles.label}>{label}</span>
      {box(key, label, example)}
    </div>
  )

  return (
    <section className={styles.table} aria-label="Vital signs sheet">
      <div className={`${styles.row} ${styles.vitalRow} ${styles.headRow}`} role="row">
        <span>Time</span>
        <span>Glucose</span>
        <span>Temp °C</span>
        <span>Pulse</span>
        <span>Resp</span>
        <span>BP</span>
        <span>SpO₂ %</span>
        <span>Pain</span>
        <span>Sign</span>
      </div>

      {/* ----- The new line ----- */}
      <div className={`${styles.row} ${styles.vitalRow} ${styles.entryRow}`} role="row">
        <div className={styles.cell}>
          <span className={styles.label}>Time</span>
          <span className={styles.timeNow}>Now</span>
        </div>
        {/* Blood glucose first (request 235): the number, then fasting or
            random and the unit (mmol/L, the UK one, unless changed). */}
        <div className={styles.cell}>
          <span className={styles.label}>Glucose</span>
          {box('glucose', 'Blood glucose', '5.4')}
          <div className={styles.glucosePicks}>
            <select
              aria-label="Fasting or random"
              className={styles.input}
              value={values.glucose_when ?? ''}
              onChange={(event) => setValues({ ...values, glucose_when: event.target.value })}
            >
              <option value="">Choose</option>
              <option value="fasting">Fasting</option>
              <option value="random">Random</option>
            </select>
            <select
              aria-label="Glucose unit"
              className={styles.input}
              value={values.glucose_unit || 'mmol/L'}
              onChange={(event) => setValues({ ...values, glucose_unit: event.target.value })}
            >
              <option value="mmol/L">mmol/L</option>
              <option value="mg/dL">mg/dL</option>
            </select>
          </div>
        </div>
        {cell('temperature_c', 'Temp °C', '36.5')}
        {cell('pulse', 'Pulse', '88')}
        {cell('breathing_rate', 'Resp', '20')}
        <div className={styles.cell}>
          <span className={styles.label}>BP</span>
          <div className={styles.bp}>
            {box('systolic', 'BP top', 'Top')}
            <span aria-hidden="true">/</span>
            {box('diastolic', 'BP bottom', 'Bottom')}
          </div>
        </div>
        {cell('spo2', 'SpO₂ %', '98')}
        {cell('pain_score', 'Pain (0 to 10)', '0')}
        <div className={styles.cell}>
          <span className={styles.label}>Sign</span>
          <span className={styles.me}>{me}</span>
        </div>
      </div>
      <div className={styles.entryFoot}>
        {problem ? <p className={styles.error}>{problem}</p> : <span />}
        <div className={styles.entryButtons}>
          <button
            type="button"
            className={`${styles.button} ${styles.primary}`}
            disabled={busy}
            onClick={save}
          >
            {busy ? 'Saving…' : 'Save readings'}
          </button>
        </div>
      </div>

      {/* ----- Every reading, newest first, by day ----- */}
      {rows.length === 0 ? <p className={styles.none}>No readings yet.</p> : null}
      {byDay(rows, (vitals) => vitals.recorded_at).map(([day, dayRows]) => (
        <div key={day} role="rowgroup">
          <div className={styles.dayRow}>{day}</div>
          {dayRows.map((vitals) => (
            <div key={vitals.id} className={`${styles.row} ${styles.vitalRow}`} role="row">
              <span className={styles.time}>{timeWords(vitals.recorded_at)}</span>
              {/* The number and unit, then Fasting or Random under it (235). */}
              <span className={styles.glucose}>
                {vitals.blood_glucose !== null && vitals.blood_glucose !== undefined ? (
                  <>
                    {vitals.blood_glucose} {vitals.glucose_unit ?? ''}
                    <small>{vitals.glucose_when === 'fasting' ? 'Fasting' : 'Random'}</small>
                  </>
                ) : (
                  ''
                )}
              </span>
              <span>{vitals.temperature_c !== null ? `${vitals.temperature_c}°C` : ''}</span>
              <span>{vitals.pulse !== null ? `${vitals.pulse} bpm` : ''}</span>
              <span>{vitals.breathing_rate !== null ? `${vitals.breathing_rate}/min` : ''}</span>
              <span>
                {vitals.systolic !== null || vitals.diastolic !== null
                  ? `${vitals.systolic ?? '?'}/${vitals.diastolic ?? '?'}`
                  : ''}
              </span>
              <span>{vitals.spo2 !== null ? `${vitals.spo2}%` : ''}</span>
              <span>
                {vitals.pain_score !== null && vitals.pain_score !== undefined
                  ? `${vitals.pain_score}/10`
                  : ''}
              </span>
              <span>{vitals.signer?.full_name ?? vitals.recorder?.full_name ?? 'Staff'}</span>
            </div>
          ))}
        </div>
      ))}
    </section>
  )
}
