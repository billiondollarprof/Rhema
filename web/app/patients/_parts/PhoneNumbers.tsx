/*
 * app/patients/_parts/PhoneNumbers.tsx: a patient's phone numbers on Edit
 * patient: which one messages go to, the others, and Add a number.
 *
 * Why: Anthony, 2026-12-22 (request 358): a saved phone number is not edited.
 * "You can add a phone number and make the new phone number the primary
 * number. So when messages are being sent, it will be sent to the primary
 * number."
 *
 * Both steps ask first in a floating window, because the patient's messages
 * will go to that number. The database does the change and keeps the old one.
 *
 * Never: delete a number, or change the main one without asking.
 */
'use client'

import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import FloatingWindow from '@/components/confirm/FloatingWindow'
import windowStyles from '@/components/confirm/FloatingWindow.module.css'
import styles from './patients.module.css'
import fileStyles from './files.module.css'
import payStyles from './payments/payments.module.css'
import { addPhone, loadOtherPhones } from '@/lib/patients/lock'
import { cleanPhone, phoneLooksRight } from '@/lib/patients/patients'

// Which window is open: adding a number, or making this one the main number.
type Asking = 'add' | { phone: string } | null

export default function PhoneNumbers({
  client,
  patientId,
  main: firstMain,
  showMain,
  onMain,
}: {
  client: SupabaseClient
  patientId: number
  main: string | null
  // False while the main number is still a box above (the first hour).
  showMain: boolean
  // Tells the form the main number changed, so saving keeps it.
  onMain: (phone: string) => void
}) {
  const [main, setMain] = useState(firstMain)
  const [others, setOthers] = useState<string[]>([])
  const [asking, setAsking] = useState<Asking>(null)
  const [typed, setTyped] = useState('')
  const [useIt, setUseIt] = useState(true)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  // ===== 1. The other numbers =====
  useEffect(() => {
    let current = true
    void loadOtherPhones(client, patientId, main).then((found) => {
      if (current) setOthers(found)
    })
    return () => {
      current = false
    }
  }, [client, patientId, main])

  const close = useCallback(() => {
    setAsking(null)
    setTyped('')
    setUseIt(true)
    setProblem(null)
  }, [])

  // ===== 2. Save a number =====
  async function save(phone: string, makeMain: boolean) {
    const clean = cleanPhone(phone)
    if (!phoneLooksRight(clean)) {
      setProblem('Type 11 digits, like 0803 555 0126.')
      return
    }
    setBusy(true)
    const wrong = await addPhone(client, patientId, clean, makeMain)
    setBusy(false)
    if (wrong) {
      setProblem(wrong)
      return
    }
    if (makeMain) {
      setMain(clean)
      onMain(clean)
    } else {
      setOthers((now) => [...now, clean])
    }
    close()
  }

  // ===== 3. The rows =====
  return (
    <div className={styles.field}>
      {showMain ? <span className={fileStyles.fieldTitle}>Phone / WhatsApp number</span> : null}
      <div className={payStyles.phones}>
        {showMain && main ? (
          <div className={payStyles.phoneRow}>
            <b>{main}</b>
            <small>Messages go here</small>
          </div>
        ) : null}
        {others.map((phone) => (
          <div key={phone} className={payStyles.phoneRow}>
            <b>{phone}</b>
            <button type="button" className={styles.button} onClick={() => setAsking({ phone })}>
              Make main
            </button>
          </div>
        ))}
        <button type="button" className={styles.button} onClick={() => setAsking('add')}>
          Add a number
        </button>
      </div>

      {/* ===== 4. Add a number ===== */}
      {asking === 'add' ? (
        <FloatingWindow
          title="Add a phone number"
          why="The number they have now is kept."
          onClose={close}
        >
          <input
            className={windowStyles.input}
            type="tel"
            inputMode="tel"
            aria-label="New phone number"
            placeholder="0803 555 0126"
            value={typed}
            autoFocus
            onChange={(event) => setTyped(event.target.value)}
          />
          <p className={windowStyles.why}>Send this patient’s messages to it?</p>
          <div className={windowStyles.choices} role="group" aria-label="Send messages to it">
            {[true, false].map((value) => (
              <button
                key={String(value)}
                type="button"
                className={useIt === value ? windowStyles.choiceOn : windowStyles.choice}
                aria-pressed={useIt === value}
                onClick={() => setUseIt(value)}
              >
                {value ? 'Yes, make it main' : 'No, just keep it'}
              </button>
            ))}
          </div>
          {problem ? <p className={windowStyles.problem}>{problem}</p> : null}
          <div className={windowStyles.buttons}>
            <button type="button" className={windowStyles.button} onClick={close}>
              Cancel
            </button>
            <button
              type="button"
              className={`${windowStyles.button} ${windowStyles.primary}`}
              disabled={busy || !typed.trim()}
              onClick={() => save(typed, useIt)}
            >
              {busy ? 'Saving…' : 'Save number'}
            </button>
          </div>
        </FloatingWindow>
      ) : null}

      {/* ===== 5. Make another number the main one ===== */}
      {asking && asking !== 'add' ? (
        <FloatingWindow
          title={`Make ${asking.phone} the main number?`}
          why="This patient’s messages will go to it from now on. The other number is kept."
          onClose={close}
        >
          {problem ? <p className={windowStyles.problem}>{problem}</p> : null}
          <div className={windowStyles.buttons}>
            <button type="button" className={windowStyles.button} onClick={close}>
              Cancel
            </button>
            <button
              type="button"
              className={`${windowStyles.button} ${windowStyles.primary}`}
              disabled={busy}
              onClick={() => save(asking.phone, true)}
            >
              {busy ? 'Saving…' : 'Make main'}
            </button>
          </div>
        </FloatingWindow>
      ) : null}
    </div>
  )
}
