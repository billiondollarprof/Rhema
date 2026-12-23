/*
 * One medicine on the record: its words, and what can be done to it.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: read or save a record outside the database rules.
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import Line from '../Line'
import OptionSelect from '@/components/options/OptionSelect'
import { doseWords } from '@/lib/record/doses'
import { naira } from '@/lib/lab/lab'
import ReasonForm from '../ReasonForm'
import styles from '../record.module.css'
import lineStyles from '../lines.module.css'
import {
  MEDICATION_STATUS,
  addLine,
  changeMedicationStatus,
  editMedication,
  when,
  type MedicalRecord,
  type Medication,
  type MedicationStatus,
} from '@/lib/record/record'
import { localNow } from './shared'

export function MedicationLine({
  medication,
  lastChange,
  client,
  staffId,
  patientId,
  reload,
  canGive = true,
  given = 0,
}: {
  medication: Medication
  // Doses of it given so far (request 240), for "2 of 6 doses given".
  given?: number
  lastChange: MedicalRecord['statusChanges'][number] | undefined
  client: SupabaseClient
  staffId: string
  patientId: number
  reload: () => void
  // false inside the chart, where Given on each row records the dose, so a
  // dose is never offered two ways in one place (request 221).
  canGive?: boolean
}) {
  const [changing, setChanging] = useState<MedicationStatus | null>(null)
  const [giving, setGiving] = useState(false)
  const [editing, setEditing] = useState(false)
  const [newName, setNewName] = useState(medication.medicine)
  const [newDose, setNewDose] = useState(medication.dose ?? '')
  const [newOften, setNewOften] = useState(medication.how_often ?? '')
  const [dose, setDose] = useState(medication.dose ?? '')
  const [givenAt, setGivenAt] = useState(localNow())
  const [problem, setProblem] = useState<string | null>(null)
  const status = MEDICATION_STATUS[medication.status]

  async function give() {
    const result = await addLine(client, 'medications_given', {
      patient_id: patientId,
      medication_id: medication.id,
      medicine: medication.medicine,
      dose: dose.trim() || null,
      given_at: new Date(givenAt).toISOString(),
      given_by: staffId,
    })
    if (result) setProblem(result)
    else {
      setGiving(false)
      setProblem(null)
      reload()
    }
  }

  async function saveEdit() {
    if (newName.trim().length < 2) {
      setProblem('Type the medicine.')
      return
    }
    const result = await editMedication(client, medication.id, {
      medicine: newName.trim(),
      dose: newDose.trim() || null,
      how_often: newOften.trim() || null,
    })
    if (result) setProblem(result)
    else {
      setEditing(false)
      setProblem(null)
      reload()
    }
  }

  const changeWords =
    lastChange && lastChange.old_status
      ? ` · ${MEDICATION_STATUS[lastChange.new_status].label} by ${lastChange.changer?.full_name ?? 'staff'}, ${when(lastChange.changed_at)}${lastChange.reason ? `: ${lastChange.reason}` : ''}`
      : ''

  return (
    <Line
      what={
        <>
          <b>{medication.medicine}</b>
          <br />
          <span className={styles.muted}>
            {[medication.dose, medication.route, medication.how_often]
              .filter(Boolean)
              .join(' · ') || 'No dose written'}
          </span>
          {medication.doses || medication.dose_price ? (
            <>
              <br />
              <span className={styles.muted}>
                {[
                  medication.doses ? doseWords(given, medication.doses) : null,
                  medication.dose_price ? `${naira(Number(medication.dose_price))} a dose` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </>
          ) : null}
        </>
      }
      status={
        <span className={`${lineStyles.pill} ${lineStyles[status.colour]}`}>{status.label}</span>
      }
      meta={`Added by ${medication.author?.full_name ?? 'staff'}, ${when(medication.created_at)}${changeWords}`}
      voided={
        medication.voided_at
          ? { reason: medication.void_reason, by: medication.voider?.full_name ?? null }
          : null
      }
      voidable={{
        client,
        table: 'patient_medications',
        id: medication.id,
        staffId,
        onDone: reload,
      }}
      actions={
        <>
          {medication.status === 'active' && canGive ? (
            <button
              className={`${lineStyles.small} ${lineStyles.primary}`}
              onClick={() => setGiving(true)}
            >
              Give dose
            </button>
          ) : null}
          {medication.status === 'active' ? (
            <button className={lineStyles.small} onClick={() => setChanging('suspended')}>
              Suspend
            </button>
          ) : null}
          {medication.status === 'suspended' ? (
            <button className={lineStyles.small} onClick={() => setChanging('active')}>
              Resume
            </button>
          ) : null}
          {medication.status !== 'stopped' ? (
            <button
              className={lineStyles.small}
              onClick={() => {
                setProblem(null)
                setEditing(true)
              }}
            >
              Edit
            </button>
          ) : null}
          {medication.status !== 'stopped' ? (
            <button className={lineStyles.small} onClick={() => setChanging('stopped')}>
              Stop
            </button>
          ) : null}
        </>
      }
      form={
        changing || giving || editing ? (
          <>
            {editing ? (
              <div className={styles.form}>
                <div className={lineStyles.fields}>
                  <div className={`${lineStyles.field} ${lineStyles.fieldWide}`}>
                    <label htmlFor={`edit-name-${medication.id}`}>Medicine</label>
                    <input
                      id={`edit-name-${medication.id}`}
                      className={lineStyles.input}
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                    />
                  </div>
                  <div className={lineStyles.field}>
                    <label htmlFor={`edit-dose-${medication.id}`}>Dose</label>
                    <OptionSelect
                      client={client}
                      staffId={staffId}
                      list="dose"
                      id={`edit-dose-${medication.id}`}
                      value={newDose}
                      onChange={setNewDose}
                      placeholder="Choose the dose"
                      otherLabel="Type the dose"
                    />
                  </div>
                  <div className={lineStyles.field}>
                    <label htmlFor={`edit-often-${medication.id}`}>How often</label>
                    <OptionSelect
                      client={client}
                      staffId={staffId}
                      list="frequency"
                      id={`edit-often-${medication.id}`}
                      value={newOften}
                      onChange={setNewOften}
                      placeholder="Choose how often"
                      otherLabel="Type how often"
                    />
                  </div>
                </div>
                {problem ? <p className={styles.error}>{problem}</p> : null}
                <div className={styles.actions}>
                  <button
                    className={`${lineStyles.small} ${lineStyles.primary}`}
                    onClick={saveEdit}
                  >
                    Save changes
                  </button>
                  <button className={lineStyles.small} onClick={() => setEditing(false)}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : null}
            {changing ? (
              <ReasonForm
                question={
                  changing === 'suspended'
                    ? `Why suspend ${medication.medicine}?`
                    : changing === 'stopped'
                      ? `Why stop ${medication.medicine}? Stopping is final.`
                      : `Why resume ${medication.medicine}?`
                }
                choices={
                  changing === 'active'
                    ? ['Doctor said to resume', 'Condition improved']
                    : // Completed first (the director, 2026-11-22, request 237:
                      // "When the treatment is completed, you stop it").
                      [
                        'Completed',
                        'Doctor said so',
                        'Side effects',
                        'Not needed now',
                        'Patient refused',
                      ]
                }
                confirmLabel={
                  changing === 'suspended' ? 'Suspend' : changing === 'stopped' ? 'Stop' : 'Resume'
                }
                onCancel={() => setChanging(null)}
                onConfirm={async (reason) => {
                  const result = await changeMedicationStatus(
                    client,
                    medication.id,
                    changing,
                    reason,
                  )
                  if (!result) {
                    setChanging(null)
                    reload()
                  }
                  return result
                }}
              />
            ) : null}
            {giving ? (
              <div className={styles.form}>
                <div className={lineStyles.fields}>
                  <div className={lineStyles.field}>
                    <label htmlFor={`dose-${medication.id}`}>Dose given</label>
                    <OptionSelect
                      client={client}
                      staffId={staffId}
                      list="dose"
                      id={`dose-${medication.id}`}
                      value={dose}
                      onChange={setDose}
                      placeholder="Choose the dose"
                      otherLabel="Type the dose"
                    />
                  </div>
                  <div className={`${lineStyles.field} ${lineStyles.fieldWide}`}>
                    <label htmlFor={`time-${medication.id}`}>Time given</label>
                    <input
                      id={`time-${medication.id}`}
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
                  <button className={`${lineStyles.small} ${lineStyles.primary}`} onClick={give}>
                    Record dose
                  </button>
                  <button className={lineStyles.small} onClick={() => setGiving(false)}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : null}
          </>
        ) : null
      }
    />
  )
}
