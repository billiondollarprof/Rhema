/*
 * The antenatal booking: the first page of the card.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: read or save a record outside the database rules.
 */
'use client'

import { useState } from 'react'
import styles from '../record.module.css'
import lineStyles from '../lines.module.css'
import { saveProfile, type Profile } from '@/lib/record/record'
import { saveBooking, type Booking } from '@/lib/record/antenatal'
import { VitalPick } from '../Observations'
import { type PartProps, wholeProblem, numberOrNull, Field, KIN_AGE, COUNT } from './fields'

// 2b. Next of kin details and the totals
export function BookingForm({
  client,
  staffId,
  patientId,
  booking,
  onDone,
  profile,
  births,
  reloadRecord,
}: PartProps & {
  booking: Booking | null
  // Gravida and para live once, in the record's profile (request 256).
  profile: Profile | null
  // How many previous pregnancies are written below, to suggest them.
  births: number
  reloadRecord?: () => void
}) {
  const start = (value: string | number | null | undefined) =>
    value === null || value === undefined ? '' : String(value)
  const [values, setValues] = useState({
    kin_occupation: start(booking?.kin_occupation),
    kin_religion: start(booking?.kin_religion),
    kin_education: start(booking?.kin_education),
    kin_age: start(booking?.kin_age),
    kin_tribe: start(booking?.kin_tribe),
    abortions: start(booking?.abortions),
    miscarriages: start(booking?.miscarriages),
    // Gravida and para: the profile's, else the booking's total from
    // before, else worked out from the previous pregnancies (this one too).
    gravida: start(
      profile?.gravida ?? booking?.total_pregnancies ?? (births > 0 ? births + 1 : null),
    ),
    para: start(profile?.para ?? (births > 0 ? births : null)),
  })
  // Worked out, not saved yet: say so under the boxes.
  const suggested = profile?.gravida == null && profile?.para == null && births > 0
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  // The box holding a value the database would refuse, shown red (252).
  const [wrongKey, setWrongKey] = useState<keyof typeof values | null>(null)
  const set = (key: keyof typeof values) => (value: string) => {
    setSaved(false)
    if (wrongKey === key) setWrongKey(null)
    setValues((now) => ({ ...now, [key]: value }))
  }
  const text = (value: string) => value.trim() || null
  async function save() {
    // Each number checked in order; the first wrong one is named and red.
    const checks: [keyof typeof values, string | null][] = [
      ['kin_age', wholeProblem('Age', values.kin_age, 0, 120)],
      ['abortions', wholeProblem('Number of abortions', values.abortions, 0, 30)],
      ['miscarriages', wholeProblem('Number of miscarriages', values.miscarriages, 0, 30)],
      ['gravida', wholeProblem('Gravida', values.gravida, 0, 30)],
      ['para', wholeProblem('Para', values.para, 0, 30)],
    ]
    const wrong = checks.find(([, words]) => words !== null)
    setWrongKey(wrong ? wrong[0] : null)
    if (wrong) {
      setProblem(wrong[1])
      return
    }
    setBusy(true)
    const result = await saveBooking(
      client,
      patientId,
      staffId,
      {
        kin_occupation: text(values.kin_occupation),
        kin_religion: text(values.kin_religion),
        kin_education: text(values.kin_education),
        kin_age: numberOrNull(values.kin_age),
        kin_tribe: text(values.kin_tribe),
        abortions: numberOrNull(values.abortions),
        miscarriages: numberOrNull(values.miscarriages),
      },
      booking !== null,
    )
    // Gravida and para go to the profile, the one place they live, so
    // "Blood group and profile" shows the same (request 256).
    const gravida = numberOrNull(values.gravida)
    const para = numberOrNull(values.para)
    let profileProblem: string | null = null
    if (!result && (gravida !== (profile?.gravida ?? null) || para !== (profile?.para ?? null))) {
      profileProblem = await saveProfile(
        client,
        {
          blood_group: profile?.blood_group ?? null,
          genotype: profile?.genotype ?? null,
          no_known_allergies: profile?.no_known_allergies ?? false,
          last_menstrual_period: profile?.last_menstrual_period ?? null,
          gravida,
          para,
        },
        patientId,
        staffId,
        Boolean(profile),
      )
      if (!profileProblem) reloadRecord?.()
    }
    setBusy(false)
    setProblem(result ?? profileProblem)
    if (!result && !profileProblem) {
      setSaved(true)
      onDone()
    }
  }
  return (
    <div className={styles.form}>
      <b>Next of kin, more details</b>
      <div className={lineStyles.fields}>
        <Field
          id="kin-occupation"
          label="Occupation"
          value={values.kin_occupation}
          onChange={set('kin_occupation')}
        />
        <Field
          id="kin-religion"
          label="Religion"
          value={values.kin_religion}
          onChange={set('kin_religion')}
        />
        <Field
          id="kin-education"
          label="Level of education"
          value={values.kin_education}
          onChange={set('kin_education')}
        />
        <div className={lineStyles.field}>
          <label htmlFor="kin-age">Age</label>
          <VitalPick
            id="kin-age"
            range={KIN_AGE}
            invalid={wrongKey === 'kin_age'}
            value={values.kin_age}
            onChange={set('kin_age')}
          />
        </div>
        <Field id="kin-tribe" label="Tribe" value={values.kin_tribe} onChange={set('kin_tribe')} />
      </div>
      <b>Pregnancies so far</b>
      <div className={lineStyles.fields}>
        <div className={lineStyles.field}>
          <label htmlFor="an-abortions">Number of abortions</label>
          <VitalPick
            id="an-abortions"
            range={COUNT}
            invalid={wrongKey === 'abortions'}
            value={values.abortions}
            onChange={set('abortions')}
          />
        </div>
        <div className={lineStyles.field}>
          <label htmlFor="an-miscarriages">Number of miscarriages</label>
          <VitalPick
            id="an-miscarriages"
            range={COUNT}
            invalid={wrongKey === 'miscarriages'}
            value={values.miscarriages}
            onChange={set('miscarriages')}
          />
        </div>
        {/* Kept once, with Blood group and profile (request 256). */}
        <div className={lineStyles.field}>
          <label htmlFor="an-total">Gravida (all pregnancies, this one too)</label>
          <VitalPick
            id="an-total"
            range={COUNT}
            invalid={wrongKey === 'gravida'}
            value={values.gravida}
            onChange={set('gravida')}
          />
        </div>
        <div className={lineStyles.field}>
          <label htmlFor="an-para">Para (births)</label>
          <VitalPick
            id="an-para"
            range={COUNT}
            invalid={wrongKey === 'para'}
            value={values.para}
            onChange={set('para')}
          />
        </div>
      </div>
      {suggested ? (
        <p className={styles.muted}>
          Worked out from the previous pregnancies below. Change it if it is wrong, then save.
        </p>
      ) : null}
      {booking?.parity ? <p className={styles.muted}>Written before: {booking.parity}</p> : null}
      {problem ? <p className={styles.error}>{problem}</p> : null}
      <div className={styles.actions}>
        <button
          className={`${lineStyles.small} ${lineStyles.primary}`}
          disabled={busy}
          onClick={save}
        >
          {busy ? 'Saving…' : saved ? 'Saved' : 'Save details'}
        </button>
      </div>
    </div>
  )
}
