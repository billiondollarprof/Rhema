/*
 * After a payment: send the patient on to a room.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: send a patient without the button being pressed.
 */
'use client'

import SearchSelect, { type SelectOption } from '@/components/options/SearchSelect'
import { unitWords, type MedicineLine } from '@/lib/medicines/medicines'
import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import styles from '../patients.module.css'
import findStyles from '../find.module.css'
import fileStyles from '../files.module.css'
import payStyles from '../payments/payments.module.css'
import { loadClinicians, sendPaidToLab, sendPaidToPharmacy } from '@/lib/payments/payments'
import { type Line } from '../PaymentsCard'

// ===== 5. Send a lab or drug payment on (request 213a) =====
// The Lab gets the tests, or the Pharmacy the drugs, already paid. "Which
// doctor wrote the paper" is optional: that person is told when lab results
// are ready.
export function SendOn({
  client,
  send,
  drugLines,
  onDone,
}: {
  client: SupabaseClient
  send: { paymentId: number; purpose: 'lab_test' | 'drugs'; lines: Line[] }
  drugLines: Record<string, MedicineLine>
  onDone: () => void
}) {
  const [doctors, setDoctors] = useState<SelectOption[]>([])
  const [doctor, setDoctor] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const toLab = send.purpose === 'lab_test'

  useEffect(() => {
    let current = true
    loadClinicians(client).then((found) => {
      if (current)
        setDoctors(found.map((person) => ({ value: person.id, label: person.full_name })))
    })
    return () => {
      current = false
    }
  }, [client])

  async function go() {
    setBusy(true)
    setProblem(null)
    const answer = toLab
      ? await sendPaidToLab(
          client,
          send.paymentId,
          send.lines.map((line) => line.label),
          doctor || null,
        )
      : await sendPaidToPharmacy(
          client,
          send.paymentId,
          send.lines.map((line) => {
            const known = drugLines[line.label]
            return {
              drug: known ? known.name : line.label,
              strength: known?.strength ?? null,
              quantity: line.qty
                ? `${line.qty}${known?.unit ? ` ${unitWords(known.unit, Number(line.qty))}` : ''}`
                : null,
            }
          }),
          doctor || null,
        )
    setBusy(false)
    if (answer) setProblem(answer)
    else setSent(true)
  }

  if (sent) {
    return (
      <div className={findStyles.ok}>
        <b>{toLab ? 'Sent to the Laboratory.' : 'Sent to the Pharmacy.'}</b>
        <button type="button" className={styles.button} onClick={onDone}>
          Done
        </button>
      </div>
    )
  }
  return (
    <div className={payStyles.payBox}>
      <b>{toLab ? 'Now send the tests to the Laboratory' : 'Now send the drugs to the Pharmacy'}</b>
      <span className={styles.muted}>
        {send.lines.map((line) => line.label + (line.qty ? ` × ${line.qty}` : '')).join(', ')}
      </span>
      <label htmlFor={`send-doctor-${send.paymentId}`} className={fileStyles.fieldTitle}>
        Which doctor wrote the paper? (optional)
      </label>
      <SearchSelect
        id={`send-doctor-${send.paymentId}`}
        value={doctor}
        placeholder="Choose the doctor"
        options={doctors}
        onChange={setDoctor}
      />
      {problem ? <p className={styles.error}>{problem}</p> : null}
      <div className={styles.buttons}>
        <button
          type="button"
          className={`${styles.button} ${styles.primary}`}
          disabled={busy}
          onClick={go}
        >
          {busy ? 'Sending…' : toLab ? 'Send to the Laboratory' : 'Send to the Pharmacy'}
        </button>
        <button type="button" className={styles.button} onClick={onDone} disabled={busy}>
          Not now
        </button>
      </div>
    </div>
  )
}
