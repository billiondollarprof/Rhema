/*
 * record/_parts/Observations.tsx: vital signs and nursing notes. The
 * doctor's consultation note moved to Consultation.tsx (2026-11-16).
 *
 * Why: the demo's "Observations" and "Consultation" tabs. The nurse takes
 * the readings and writes the notes at the nursing station, and the doctor
 * writes the consultation in the consultant room.
 *
 * Sections in this file:
 *   1. Vital signs: the newest readings first, and Take new readings.
 *   2. Nursing notes: one short note per line, and Add a note.
 *
 * Never: change a saved reading or note. A wrong one is voided with a
 * reason and written again, so the record shows what was corrected.
 *
 * Its pieces are in observations/ (request 363, 2026-12-23).
 */
'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import Line from './Line'
import Section, { EmptyLine } from './Section'
import styles from './record.module.css'
import lineStyles from './lines.module.css'
import {
  addLine,
  loadVitalMeasures,
  saveVitalMeasure,
  when,
  type VitalMeasure,
} from '@/lib/record/record'
import { recall, remember } from '@/lib/cache/memory'
import { bmiOf, bmiWords, rememberNumber, usedNumbers, vitalsProblem } from '@/lib/record/vitals'
import { type Props, voidedOf } from './observations/shared'
import { type Glucose, EMPTY_GLUCOSE, readGlucose, RANGES } from './observations/readings'
import { VitalPick, ExtraPick } from './observations/VitalPick'
import { VitalsReadings } from './observations/VitalsReadings'
import { GlucoseBox } from './observations/GlucoseBox'

// Kept reachable from here, so nobody who uses them had to change.
export {
  type Range,
  RANGES,
  type Glucose,
  EMPTY_GLUCOSE,
  readGlucose,
} from './observations/readings'
export { GlucoseBox } from './observations/GlucoseBox'
export { NursingNotesSection } from './observations/NursingNotes'
export { VitalPick } from './observations/VitalPick'

export function VitalsSection({ client, staffId, patientId, record, reload }: Props) {
  const empty = {
    systolic: '',
    diastolic: '',
    temperature_c: '',
    pulse: '',
    breathing_rate: '',
    spo2: '',
    weight_kg: '',
    height_cm: '',
    pain_score: '',
  }
  const [adding, setAdding] = useState(false)
  const [values, setValues] = useState<Record<string, string>>(empty)
  const [glucose, setGlucose] = useState<Glucose>(EMPTY_GLUCOSE)
  const [problem, setProblem] = useState<string | null>(null)
  // The box holding a value the database would refuse, shown red (252).
  const [wrongKey, setWrongKey] = useState<string | null>(null)
  // "Other" vital signs: the measures this person has typed before, and the
  // standard ones, each with a box (Anthony, 2026-11-11).
  const [measures, setMeasures] = useState<VitalMeasure[]>(
    () => recall<VitalMeasure[]>(staffId, 'vital-measures') ?? [],
  )
  const [extraValues, setExtraValues] = useState<Record<number, string>>({})
  const [addingOther, setAddingOther] = useState(false)
  const [otherName, setOtherName] = useState('')
  const [otherUnit, setOtherUnit] = useState('')

  useEffect(() => {
    let current = true
    loadVitalMeasures(client).then((fresh) => {
      if (!current || !fresh) return
      remember(staffId, 'vital-measures', fresh)
      setMeasures(fresh)
    })
    return () => {
      current = false
    }
  }, [client, staffId])

  async function addOther() {
    if (otherName.trim().length < 2) {
      setProblem('Type the name of the vital sign.')
      return
    }
    const id = await saveVitalMeasure(client, otherName.trim(), otherUnit.trim() || null)
    if (id === null) {
      setProblem('It could not be added. Check the internet and try again.')
      return
    }
    const fresh = await loadVitalMeasures(client)
    if (fresh) {
      remember(staffId, 'vital-measures', fresh)
      setMeasures(fresh)
    }
    setAddingOther(false)
    setOtherName('')
    setOtherUnit('')
    setProblem(null)
    // Straight to the new box, ready for the number (request 236).
    window.setTimeout(() => {
      const box = document.getElementById(`vit-x-${id}`)
      box?.scrollIntoView({ block: 'center' })
      box?.focus()
    }, 50)
  }

  async function add() {
    // Turn each box into a number, or leave it out when it is empty.
    const numbers: Record<string, number | null> = {}
    for (const [key, text] of Object.entries(values)) {
      numbers[key] = text.trim() === '' ? null : Number(text)
      if (Number.isNaN(numbers[key])) {
        setProblem('Use numbers only.')
        return
      }
    }
    const extras: { measure: VitalMeasure; value: number }[] = []
    for (const measure of measures) {
      const text = (extraValues[measure.id] ?? '').trim()
      if (text === '') continue
      const value = Number(text)
      if (Number.isNaN(value) || Math.abs(value) > 100000) {
        setProblem('Use numbers only.')
        return
      }
      extras.push({ measure, value })
    }
    // Blood glucose: fasting or random and its unit go with it (request 235).
    const read = readGlucose(glucose)
    if ('problem' in read) {
      setProblem(read.problem)
      return
    }
    if (read.values) Object.assign(numbers, read.values)
    const hasFixed = Object.values(numbers).some((n) => n !== null)
    if (!hasFixed && extras.length === 0) {
      setProblem('Fill in at least one reading.')
      return
    }
    // A number the database would refuse is named first (request 248).
    const wrong = vitalsProblem(numbers)
    setWrongKey(wrong?.key ?? null)
    if (wrong) {
      setProblem(wrong.words)
      return
    }
    if (hasFixed) {
      const result = await addLine(client, 'vital_signs', {
        patient_id: patientId,
        ...numbers,
        recorded_by: staffId,
      })
      if (result) {
        setProblem(result)
        return
      }
    }
    for (const { measure, value } of extras) {
      // Kept to offer next time, as a bare number (request 236).
      rememberNumber(staffId, measure.id, value)
      const result = await addLine(client, 'vital_extras', {
        patient_id: patientId,
        measure_id: measure.id,
        name: measure.name,
        unit: measure.unit,
        value,
        recorded_by: staffId,
      })
      if (result) {
        setProblem(result)
        return
      }
    }
    setAdding(false)
    setValues(empty)
    setGlucose(EMPTY_GLUCOSE)
    setExtraValues({})
    setProblem(null)
    reload()
  }

  const box = (key: string, label: string) => (
    <div className={lineStyles.field} key={key}>
      <label htmlFor={`vit-${key}`}>{label}</label>
      <VitalPick
        id={`vit-${key}`}
        range={RANGES[key]}
        value={values[key]}
        invalid={wrongKey === key}
        onChange={(value) => {
          // Changing the red box takes the red off; it is checked again on Save.
          if (wrongKey === key) setWrongKey(null)
          setValues({ ...values, [key]: value })
        }}
      />
    </div>
  )

  return (
    <Section
      title="Vital signs"
      count={
        record.vitals.filter((v) => !v.voided_at).length +
        record.vitalExtras.filter((v) => !v.voided_at).length
      }
      open
    >
      {record.vitals.length === 0 && record.vitalExtras.length === 0 ? (
        <EmptyLine text="No readings taken yet." />
      ) : null}
      {record.vitals.map((vitals) => (
        <Line
          key={vitals.id}
          what={<b>{when(vitals.recorded_at)}</b>}
          meta={`Taken by ${vitals.signer?.full_name ?? vitals.recorder?.full_name ?? 'staff'}`}
          voided={voidedOf(vitals)}
          voidable={{
            client,
            table: 'vital_signs',
            id: vitals.id,
            staffId,
            onDone: reload,
          }}
        >
          <VitalsReadings vitals={vitals} />
        </Line>
      ))}
      {record.vitalExtras.map((extra) => (
        <Line
          key={`extra-${extra.id}`}
          what={
            <b>
              {extra.name}: {extra.value}
              {extra.unit ? ` ${extra.unit}` : ''}
            </b>
          }
          meta={`Taken by ${extra.recorder?.full_name ?? 'staff'}, ${when(extra.recorded_at)}`}
          voided={voidedOf(extra)}
          voidable={{ client, table: 'vital_extras', id: extra.id, staffId, onDone: reload }}
        />
      ))}
      {adding ? (
        <div className={styles.form}>
          <div className={lineStyles.fields}>
            <GlucoseBox id="vit-glucose" glucose={glucose} onChange={setGlucose} />
            {box('systolic', 'BP top (systolic)')}
            {box('diastolic', 'BP bottom (diastolic)')}
            {box('temperature_c', 'Temperature °C')}
            {box('pulse', 'Pulse (bpm)')}
            {box('breathing_rate', 'Breathing (/min)')}
            {box('spo2', 'Oxygen SpO2 (%)')}
            {box('weight_kg', 'Weight (kg)')}
            {box('height_cm', 'Height (cm)')}
            {/* BMI, worked out as the weight and height are picked (235). */}
            {bmiWords(bmiOf(Number(values.weight_kg) || null, Number(values.height_cm) || null)) ? (
              <p className={`${lineStyles.fieldWide} ${lineStyles.bmiLine}`}>
                {bmiWords(
                  bmiOf(Number(values.weight_kg) || null, Number(values.height_cm) || null),
                )}
              </p>
            ) : null}
            {box('pain_score', 'Pain (0 to 10)')}
            {measures.map((measure) => (
              <div className={lineStyles.field} key={`measure-${measure.id}`}>
                <label htmlFor={`vit-x-${measure.id}`}>
                  {measure.name}
                  {measure.unit ? ` (${measure.unit})` : ''}
                </label>
                {/* The numbers typed before for this sign to pick from, with
                    Other to type a new one; the first time, a number box. */}
                <ExtraPick
                  id={`vit-x-${measure.id}`}
                  numbers={usedNumbers(staffId, measure.id)}
                  value={extraValues[measure.id] ?? ''}
                  onChange={(value) => setExtraValues({ ...extraValues, [measure.id]: value })}
                />
              </div>
            ))}
          </div>
          {/* A vital sign that has no box: type its name once; it stays here
              for next time. */}
          {addingOther ? (
            <div className={lineStyles.fields}>
              <div className={lineStyles.field}>
                <label htmlFor="vit-other-name">Name of the vital sign</label>
                <input
                  id="vit-other-name"
                  className={lineStyles.input}
                  placeholder="e.g. Blood sugar"
                  maxLength={60}
                  value={otherName}
                  onChange={(e) => setOtherName(e.target.value)}
                />
              </div>
              <div className={lineStyles.field}>
                <label htmlFor="vit-other-unit">Unit (optional)</label>
                <input
                  id="vit-other-unit"
                  className={lineStyles.input}
                  placeholder="e.g. mmol/L"
                  maxLength={20}
                  value={otherUnit}
                  onChange={(e) => setOtherUnit(e.target.value)}
                />
              </div>
              <div className={styles.actions}>
                <button className={`${lineStyles.small} ${lineStyles.primary}`} onClick={addOther}>
                  Add vital sign
                </button>
                <button className={lineStyles.small} onClick={() => setAddingOther(false)}>
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className={styles.actions}>
              <button className={lineStyles.small} onClick={() => setAddingOther(true)}>
                + Other vital sign
              </button>
            </div>
          )}
          {problem ? <p className={styles.error}>{problem}</p> : null}
          <div className={styles.actions}>
            <button className={`${lineStyles.small} ${lineStyles.primary}`} onClick={add}>
              Save readings
            </button>
            <button className={lineStyles.small} onClick={() => setAdding(false)}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className={styles.actions}>
          <button className={lineStyles.small} onClick={() => setAdding(true)}>
            + Take new readings
          </button>
          {/* Every reading as a sheet, full page (request 224). */}
          <Link
            className={lineStyles.small}
            href={`/patients/record/sheet/?p=${patientId}&s=vitals`}
          >
            Open the vital signs sheet
          </Link>
        </div>
      )}
    </Section>
  )
}
