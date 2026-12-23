/*
 * The antenatal client's own details.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: read or save a record outside the database rules.
 */
'use client'

import { useState } from 'react'
import styles from '../record.module.css'
import lineStyles from '../lines.module.css'
import OptionSelect from '@/components/options/OptionSelect'
import { EDUCATION, MARITAL, RELIGIONS, saveBooking, type Booking } from '@/lib/record/antenatal'
import { type Props, Choices } from './visitParts'

// ===== 4. The woman herself =====
export function ClientPart({
  client,
  staffId,
  patientId,
  onDone,
  booking,
}: Props & { booking: Booking | null }) {
  const [editing, setEditing] = useState(false)
  const [marital, setMarital] = useState(booking?.client_marital_status ?? '')
  const [religion, setReligion] = useState(booking?.client_religion ?? '')
  const [education, setEducation] = useState(booking?.client_education ?? '')
  const [occupation, setOccupation] = useState(booking?.client_occupation ?? '')
  const [tribe, setTribe] = useState(booking?.client_tribe ?? '')
  const [problem, setProblem] = useState<string | null>(null)

  async function save() {
    const result = await saveBooking(
      client,
      patientId,
      staffId,
      {
        client_marital_status: marital || null,
        client_religion: religion || null,
        client_education: education || null,
        client_occupation: occupation || null,
        client_tribe: tribe || null,
      },
      Boolean(booking),
    )
    if (result) setProblem(result)
    else {
      setEditing(false)
      setProblem(null)
      onDone()
    }
  }

  if (!editing) {
    const facts = [
      booking?.client_marital_status,
      booking?.client_religion,
      booking?.client_education,
      booking?.client_occupation,
      booking?.client_tribe,
    ].filter(Boolean)
    return (
      <div className={styles.form}>
        <b>About her</b>
        <p className={styles.muted}>{facts.length ? facts.join(' · ') : 'Not filled in yet.'}</p>
        <div className={styles.actions}>
          <button className={lineStyles.small} onClick={() => setEditing(true)}>
            {facts.length ? 'Edit' : 'Fill in'}
          </button>
        </div>
      </div>
    )
  }
  return (
    <div className={styles.form}>
      <b>About her</b>
      <Choices label="Marital status" options={MARITAL} value={marital} onChange={setMarital} />
      <Choices label="Religion" options={RELIGIONS} value={religion} onChange={setReligion} />
      <Choices
        label="Level of education"
        options={EDUCATION}
        value={education}
        onChange={setEducation}
      />
      <div className={lineStyles.fields}>
        <div className={lineStyles.field}>
          <label htmlFor="client-occupation">Occupation</label>
          <OptionSelect
            client={client}
            staffId={staffId}
            list="occupation"
            id="client-occupation"
            value={occupation}
            onChange={setOccupation}
            placeholder="Choose the occupation"
            otherLabel="Type the occupation"
          />
        </div>
        <div className={lineStyles.field}>
          <label htmlFor="client-tribe">Tribe</label>
          <OptionSelect
            client={client}
            staffId={staffId}
            list="tribe"
            id="client-tribe"
            value={tribe}
            onChange={setTribe}
            placeholder="Choose the tribe"
            otherLabel="Type the tribe"
          />
        </div>
      </div>
      {problem ? <p className={styles.error}>{problem}</p> : null}
      <div className={styles.actions}>
        <button className={`${lineStyles.small} ${lineStyles.primary}`} onClick={save}>
          Save
        </button>
        <button className={lineStyles.small} onClick={() => setEditing(false)}>
          Cancel
        </button>
      </div>
    </div>
  )
}
