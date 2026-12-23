/*
 * The doses given, on the record.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: read or save a record outside the database rules.
 */
'use client'

import { useState } from 'react'
import Line from '../Line'
import MedicinePicker from '@/components/medicines/MedicinePicker'
import OptionSelect from '@/components/options/OptionSelect'
import { medicineWords } from '@/lib/medicines/medicines'
import Section, { EmptyLine } from '../Section'
import styles from '../record.module.css'
import lineStyles from '../lines.module.css'
import chartStyles from '../chart.module.css'
import { addLine, when } from '@/lib/record/record'
import { type Props, localNow } from './shared'

// ===== 2. Doses given =====
// bare: shown inside the medication chart, opened in place by "Correct or
// add a dose" (request 221a).
export function DosesSection({
  client,
  staffId,
  patientId,
  record,
  reload,
  bare = false,
}: Props & { bare?: boolean }) {
  const [adding, setAdding] = useState(false)
  const [medicine, setMedicine] = useState('')
  const [strength, setStrength] = useState('')
  const [dose, setDose] = useState('')
  const [givenAt, setGivenAt] = useState(localNow())
  const [problem, setProblem] = useState<string | null>(null)

  async function add() {
    if (medicine.trim().length < 2) {
      setProblem('Choose the medicine.')
      return
    }
    const result = await addLine(client, 'medications_given', {
      patient_id: patientId,
      medicine: medicineWords(medicine.trim(), strength.trim()),
      dose: dose.trim() || null,
      given_at: new Date(givenAt).toISOString(),
      given_by: staffId,
    })
    if (result) setProblem(result)
    else {
      setAdding(false)
      setMedicine('')
      setStrength('')
      setDose('')
      setProblem(null)
      reload()
    }
  }

  const body = (
    <>
      {record.doses.length === 0 ? <EmptyLine text="No doses recorded yet." /> : null}
      {record.doses.map((given) => (
        <Line
          key={given.id}
          what={<b>{[given.medicine, given.dose].filter(Boolean).join(' · ')}</b>}
          status={
            <span className={`${lineStyles.pill} ${lineStyles.grey}`}>{when(given.given_at)}</span>
          }
          meta={
            given.not_given_reason
              ? `Not given: ${given.not_given_reason}. Written by ${given.giver?.full_name ?? 'staff'}`
              : `Given by ${given.giver?.full_name ?? 'staff'}`
          }
          voided={
            given.voided_at
              ? { reason: given.void_reason, by: given.voider?.full_name ?? null }
              : null
          }
          voidable={{ client, table: 'medications_given', id: given.id, staffId, onDone: reload }}
        />
      ))}
      {adding ? (
        <div className={styles.form}>
          <div className={lineStyles.fields}>
            <div className={`${lineStyles.field} ${lineStyles.fieldWide}`}>
              <label htmlFor="given-name">Medicine</label>
              <MedicinePicker
                client={client}
                staffId={staffId}
                id="given-name"
                name={medicine}
                strength={strength}
                onChange={(name, picked) => {
                  setMedicine(name)
                  setStrength(picked)
                }}
              />
            </div>
            <div className={lineStyles.field}>
              <label htmlFor="given-dose">Dose</label>
              <OptionSelect
                client={client}
                staffId={staffId}
                list="dose"
                id="given-dose"
                value={dose}
                onChange={setDose}
                placeholder="Choose the dose"
                otherLabel="Type the dose"
              />
            </div>
            <div className={`${lineStyles.field} ${lineStyles.fieldWide}`}>
              <label htmlFor="given-time">Time given</label>
              <input
                id="given-time"
                className={lineStyles.input}
                type="datetime-local"
                max={localNow()}
                value={givenAt}
                onChange={(e) => setGivenAt(e.target.value)}
              />
            </div>
          </div>
          {problem ? <p className={styles.error}>{problem}</p> : null}
          <div className={styles.actions}>
            <button className={`${lineStyles.small} ${lineStyles.primary}`} onClick={add}>
              Record dose
            </button>
            <button className={lineStyles.small} onClick={() => setAdding(false)}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className={styles.actions}>
          <button className={lineStyles.small} onClick={() => setAdding(true)}>
            + Record a dose not on the list
          </button>
        </div>
      )}
    </>
  )
  return bare ? (
    <div id="record-doses" className={chartStyles.manage}>
      {body}
    </div>
  ) : (
    <Section
      title="Doses given"
      count={record.doses.filter((d) => !d.voided_at).length}
      open
      id="record-doses"
    >
      {body}
    </Section>
  )
}
