/*
 * The mother's earlier pregnancies, on the antenatal card.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: read or save a record outside the database rules.
 */
'use client'

import { useState } from 'react'
import Line from '../Line'
import { EmptyLine } from '../Section'
import styles from '../record.module.css'
import lineStyles from '../lines.module.css'
import { addLine, when } from '@/lib/record/record'
import { type Pregnancy } from '@/lib/record/antenatal'
import { VitalPick } from '../Observations'
import {
  type PartProps,
  today,
  weightWords,
  dateWords,
  voidedOf,
  Field,
  BIRTH_WEIGHT,
  PickOrType,
  DURATIONS,
  DELIVERY_METHODS,
} from './fields'

// 2d. Previous pregnancies, and the baby if it died
export function PregnanciesPart({
  client,
  staffId,
  patientId,
  pregnancies,
  onDone,
}: PartProps & { pregnancies: Pregnancy[] }) {
  const empty = {
    born_on: '',
    duration: '',
    birth_weight: '',
    delivery_method: '',
    baby_sex: '',
    age_at_death: '',
    cause_of_death: '',
  }
  const [adding, setAdding] = useState(false)
  const [values, setValues] = useState(empty)
  const [died, setDied] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  // A new number after each save, so the picks start fresh for the next one.
  const [formKey, setFormKey] = useState(0)
  const set = (key: keyof typeof empty) => (value: string) =>
    setValues((now) => ({ ...now, [key]: value }))
  // another: keep the form open for the next child.
  async function add(another: boolean) {
    if (values.born_on && values.born_on > today()) {
      setProblem('The date of birth cannot be in the future.')
      return
    }
    const answer = await addLine(client, 'previous_pregnancies', {
      patient_id: patientId,
      born_on: values.born_on || null,
      duration: values.duration.trim() || null,
      // A number picked is saved with its unit, as before: "3.2 kg".
      birth_weight: weightWords(values.birth_weight),
      delivery_method: values.delivery_method.trim() || null,
      baby_sex: values.baby_sex || null,
      baby_died: died,
      age_at_death: died ? values.age_at_death.trim() || null : null,
      cause_of_death: died ? values.cause_of_death.trim() || null : null,
      recorded_by: staffId,
    })
    setProblem(answer)
    if (!answer) {
      // "Save and add another" keeps the form open, empty, for the next
      // child (request 258, 2026-11-26: "there's no button to add another
      // baby or another pregnancy").
      setAdding(another)
      setValues(empty)
      setDied(false)
      // The picks inside the form start fresh too.
      setFormKey((key) => key + 1)
      onDone()
    }
  }
  return (
    <div className={styles.form}>
      <b>Previous pregnancies</b>
      {pregnancies.length === 0 ? <EmptyLine text="None recorded yet." /> : null}
      {pregnancies.map((line, at) => (
        <Line
          key={line.id}
          what={
            <>
              <b>
                Pregnancy {at + 1}
                {line.born_on ? `, born ${dateWords(line.born_on)}` : ''}
              </b>
              <br />
              <span className={styles.muted}>
                {[
                  line.duration,
                  line.birth_weight,
                  line.delivery_method,
                  line.baby_sex === 'male' ? 'Male' : line.baby_sex === 'female' ? 'Female' : null,
                ]
                  .filter(Boolean)
                  .join(' · ') || 'No details'}
              </span>
              {line.baby_died ? (
                <>
                  <br />
                  <span className={styles.muted}>
                    Baby died{line.age_at_death ? `: ${line.age_at_death}` : ''}
                    {line.cause_of_death ? `, ${line.cause_of_death}` : ''}
                  </span>
                </>
              ) : null}
            </>
          }
          status={
            line.baby_died ? (
              <span className={`${lineStyles.pill} ${lineStyles.grey}`}>Not alive</span>
            ) : null
          }
          meta={`Recorded by ${line.recorder?.full_name ?? 'staff'}, ${when(line.created_at)}`}
          voided={voidedOf(line)}
          voidable={{ client, table: 'previous_pregnancies', id: line.id, staffId, onDone }}
        />
      ))}
      {adding ? (
        <>
          <div className={lineStyles.fields} key={formKey}>
            <Field
              id="pp-born"
              label="Date of birth"
              type="date"
              max={today()}
              invalid={problem === 'The date of birth cannot be in the future.'}
              value={values.born_on}
              onChange={set('born_on')}
            />
            {/* Picked, not typed, with Other (request 255). */}
            <div className={lineStyles.field}>
              <label htmlFor="pp-weight">Birth weight (kg)</label>
              <VitalPick
                id="pp-weight"
                range={BIRTH_WEIGHT}
                value={values.birth_weight}
                onChange={set('birth_weight')}
              />
            </div>
            <PickOrType
              id="pp-duration"
              label="Duration of pregnancy"
              options={DURATIONS}
              value={values.duration}
              onChange={set('duration')}
              maxLength={40}
            />
            <PickOrType
              id="pp-method"
              label="Method of delivery"
              options={DELIVERY_METHODS}
              value={values.delivery_method}
              onChange={set('delivery_method')}
              maxLength={60}
            />
            <div className={lineStyles.field}>
              <label htmlFor="pp-sex">Sex</label>
              <select
                id="pp-sex"
                className={lineStyles.input}
                value={values.baby_sex}
                onChange={(event) => set('baby_sex')(event.target.value)}
              >
                <option value="">Not given</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
              </select>
            </div>
          </div>
          <label className={lineStyles.checkbox}>
            <input
              type="checkbox"
              checked={died}
              onChange={(event) => setDied(event.target.checked)}
            />
            The baby died
          </label>
          {died ? (
            <div className={lineStyles.fields}>
              <Field
                id="pp-age-death"
                label="Age at death"
                placeholder="e.g. Stillbirth"
                value={values.age_at_death}
                onChange={set('age_at_death')}
              />
              <Field
                id="pp-cause"
                label="Cause of death"
                value={values.cause_of_death}
                onChange={set('cause_of_death')}
              />
            </div>
          ) : null}
        </>
      ) : null}
      {problem ? <p className={styles.error}>{problem}</p> : null}
      <div className={styles.actions}>
        {adding ? (
          <>
            <button
              className={`${lineStyles.small} ${lineStyles.primary}`}
              onClick={() => add(false)}
            >
              Save pregnancy
            </button>
            <button className={lineStyles.small} onClick={() => add(true)}>
              Save and add another
            </button>
            <button className={lineStyles.small} onClick={() => setAdding(false)}>
              Cancel
            </button>
          </>
        ) : (
          <button className={lineStyles.small} onClick={() => setAdding(true)}>
            {pregnancies.some((line) => !line.voided_at)
              ? '+ Add another pregnancy'
              : '+ Add a previous pregnancy'}
          </button>
        )}
      </div>
    </div>
  )
}
