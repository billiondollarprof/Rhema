/*
 * app/patients/_parts/StayCard.tsx: Inpatient or Outpatient, on the
 * patient's page, with Admit and Discharge.
 *
 * Why: Anthony, 2026-11-23 (requests 240 and 242): "a patient can be marked
 * inpatient or outpatient"; Admit by "the doctor, the matron, the front
 * desk"; once the bill is paid "the system can ask the doctor to discharge
 * this patient... once discharge is clicked the person [goes] to
 * outpatient".
 *
 * Every member of staff sees whether the patient is in. Admit asks once.
 * Discharge opens the pop-up (DischargeFlow): are you sure, the bill, then the
 * PIN (requests 260 and 273). When the stay's bill is paid and nothing is
 * owed, the person who may discharge sees "The bill is paid. Discharge this
 * patient?".
 *
 * Admitted on (request 247, 2026-11-24): the Front Desk, a doctor or the
 * matron can set the day the stay began, for a patient already on the ward
 * before the app had stays; everything given since that day is on the bill.
 *
 * Never: decide access here. The database refuses anybody else.
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import styles from './patients.module.css'
import type { StaffMember } from '@/lib/auth/session'
import { HOSPITAL_TIME_ZONE } from '@/lib/time/zone'
import { admit, canAdmit, canDischarge, setAdmittedOn, type Stay } from '@/lib/stay/stay'
import DischargeFlow from './DischargeFlow'
import FloatingWindow from '@/components/confirm/FloatingWindow'
import windowStyles from '@/components/confirm/FloatingWindow.module.css'
import type { Statement } from '@/lib/bills/bills'

const since = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', {
    timeZone: HOSPITAL_TIME_ZONE,
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })

export default function StayCard({
  client,
  staff,
  patientId,
  stay,
  statement,
  onChanged,
}: {
  client: SupabaseClient
  staff: StaffMember
  patientId: number
  // undefined while loading; null for an outpatient.
  stay: Stay | null | undefined
  // The stay's bill statement, when this person may see it.
  statement: Statement | null
  onChanged: () => void
}) {
  const [asking, setAsking] = useState<'admit' | null>(null)
  // The Discharge pop-up (request 260): the bill, then the PIN.
  const [discharging, setDischarging] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  // Changing the day the stay began: the date box is open.
  const [changingDay, setChangingDay] = useState(false)
  const [day, setDay] = useState('')

  if (stay === undefined) return null

  // Today in Lagos, for the date box's last day (no day in the future).
  const today = new Date().toLocaleDateString('en-CA', { timeZone: HOSPITAL_TIME_ZONE })

  async function saveDay() {
    if (!day) {
      setProblem('Choose the day.')
      return
    }
    setBusy(true)
    const failed = await setAdmittedOn(client, patientId, day)
    setBusy(false)
    setProblem(failed)
    if (!failed) {
      setChangingDay(false)
      onChanged()
    }
  }

  async function go() {
    setBusy(true)
    const failed = await admit(client, patientId)
    setBusy(false)
    setProblem(failed)
    setAsking(null)
    if (!failed) onChanged()
  }

  // The bill is paid and nothing is owed: offer Discharge first.
  // (A bill the deposits already cover counts as paid.)
  const settled =
    Boolean(statement?.admitted) &&
    (statement?.bills ?? []).length > 0 &&
    (statement?.balance ?? 1) <= 0

  return (
    <div className={styles.factGroup}>
      <h3>Stay</h3>
      <p>
        {stay ? (
          <>
            <span className={`${styles.tag} ${styles.tagBusy}`}>Inpatient</span> since{' '}
            {since(stay.admitted_at)}
            {stay.admitter ? `, admitted by ${stay.admitter.full_name}` : ''}
          </>
        ) : (
          <span className={styles.tag}>Outpatient</span>
        )}
      </p>

      {settled && canDischarge(staff) && asking === null && !discharging ? (
        <p className={styles.ok}>
          <b>The bill is paid. Discharge this patient?</b>
        </p>
      ) : null}

      {asking ? (
        <FloatingWindow
          title="Admit this patient?"
          why="They become an inpatient from now. Everything given to them during the stay goes on their bill."
          onClose={() => (busy ? undefined : setAsking(null))}
        >
          <div className={windowStyles.buttons}>
            <button
              type="button"
              className={windowStyles.button}
              disabled={busy}
              onClick={() => setAsking(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className={`${windowStyles.button} ${windowStyles.primary}`}
              disabled={busy}
              onClick={() => go()}
            >
              {busy ? 'Saving…' : 'Yes, admit'}
            </button>
          </div>
        </FloatingWindow>
      ) : null}
      {!asking ? (
        <div className={styles.dispenseRow}>
          {!stay && canAdmit(staff) ? (
            <button type="button" className={styles.button} onClick={() => setAsking('admit')}>
              Admit
            </button>
          ) : null}
          {stay && canAdmit(staff) && !changingDay ? (
            <button
              type="button"
              className={styles.button}
              onClick={() => {
                setDay(
                  new Date(stay.admitted_at).toLocaleDateString('en-CA', {
                    timeZone: HOSPITAL_TIME_ZONE,
                  }),
                )
                setChangingDay(true)
              }}
            >
              Change admitted on
            </button>
          ) : null}
          {stay && canDischarge(staff) ? (
            <button
              type="button"
              className={settled ? `${styles.button} ${styles.primary}` : styles.button}
              onClick={() => setDischarging(true)}
            >
              Discharge
            </button>
          ) : null}
        </div>
      ) : null}
      {/* The day the stay began: everything given since then is billed. */}
      {changingDay ? (
        <div className={styles.dispenseRow}>
          <label htmlFor="admitted-on">Admitted on</label>
          <input
            id="admitted-on"
            type="date"
            className={`${styles.input} ${styles.dayInput}`}
            max={today}
            value={day}
            onChange={(event) => setDay(event.target.value)}
          />
          <button
            type="button"
            className={styles.button}
            disabled={busy}
            onClick={() => setChangingDay(false)}
          >
            Cancel
          </button>
          <button
            type="button"
            className={`${styles.button} ${styles.primary}`}
            disabled={busy}
            onClick={saveDay}
          >
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      ) : null}
      {problem ? <p className={styles.muted}>{problem}</p> : null}
      {discharging ? (
        <DischargeFlow
          client={client}
          staff={staff}
          patientId={patientId}
          onClose={() => setDischarging(false)}
          onDone={() => {
            setDischarging(false)
            onChanged()
          }}
        />
      ) : null}
    </div>
  )
}
