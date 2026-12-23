/*
 * app/patients/_parts/DischargeFlow.tsx: the Discharge pop-up, step by step.
 *
 * Why: Anthony, 2026-11-27 (request 260) and 2026-12-02 (request 273): "let it
 * show something like a pop-up in the middle of the screen asking you, do you
 * want to discharge this patient... yes and cancel... when you say yes, it
 * takes you to the bill... shows the prepared bill... and then it says
 * complete the discharge... plus a cancel button." "The last part should
 * request for PIN."
 *
 * Steps: 1. Discharge this patient? Yes or Cancel. 2. The bill: what was
 * taken, what was paid, what is owed, then Complete the discharge (or Discharge
 * on credit, for a doctor, the matron or the admin, when money is owed). 3. The
 * person's own PIN.
 *
 * The database decides everything (who may, the money rules, the PIN, the
 * lock after 5 wrong tries): supabase/migrations/20261202065807_discharge_
 * with_pin.sql. This only asks, and says plainly when it refuses.
 *
 * Never: keep the PIN after it is sent, or discharge when Cancel is tapped.
 */
'use client'

import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import styles from './patients.module.css'
import payStyles from './payments/payments.module.css'
import CodeBoxes from '@/components/auth/CodeBoxes'
import { PIN_LENGTH } from '@/lib/auth/config'
import { useAuth, type StaffMember } from '@/lib/auth/session'
import { loadStatement, sumOf, type Statement } from '@/lib/bills/bills'
import { naira } from '@/lib/history/history'
import { HOSPITAL_TIME_ZONE } from '@/lib/time/zone'
import { canDischargeOnCredit, discharge } from '@/lib/stay/stay'

type Step = 'ask' | 'bill' | 'pin'

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', {
    timeZone: HOSPITAL_TIME_ZONE,
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })

export default function DischargeFlow({
  client,
  staff,
  patientId,
  onClose,
  onDone,
}: {
  client: SupabaseClient
  staff: StaffMember
  patientId: number
  onClose: () => void
  onDone: () => void
}) {
  const auth = useAuth()
  const [step, setStep] = useState<Step>('ask')
  const [statement, setStatement] = useState<Statement | null | undefined>(undefined)
  const [onCredit, setOnCredit] = useState(false)
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  // The bill is read fresh when the pop-up opens, so the figures are current.
  useEffect(() => {
    let current = true
    void loadStatement(client, patientId).then((found) => {
      if (current) setStatement(found)
    })
    return () => {
      current = false
    }
  }, [client, patientId])

  const owed = statement?.balance ?? 0
  const hasBill = (statement?.bills ?? []).length > 0
  const mayCredit = canDischargeOnCredit(staff)
  // The Front Desk needs a prepared bill and nothing owed (the database too).
  const refusedForDesk = !mayCredit && (!hasBill || owed > 0)

  async function confirm(typed: string) {
    if (busy || typed.length !== PIN_LENGTH) return
    setBusy(true)
    setProblem(null)
    const answer = await discharge(client, patientId, typed, onCredit)
    setBusy(false)
    setPin('')
    if (answer.done) {
      onDone()
      return
    }
    if (answer.signOut) {
      await auth.signOut()
      return
    }
    setProblem(answer.words)
  }

  return (
    <div className={payStyles.flowBackdrop}>
      <div
        className={payStyles.flowDialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="discharge-title"
      >
        {/* ----- 1. Are you sure ----- */}
        {step === 'ask' ? (
          <>
            <h3 id="discharge-title">Discharge this patient?</h3>
            <div className={payStyles.flowButtons}>
              <button type="button" className={styles.button} onClick={onClose}>
                Cancel
              </button>
              <button
                type="button"
                className={`${styles.button} ${styles.primary}`}
                onClick={() => setStep('bill')}
              >
                Yes
              </button>
            </div>
          </>
        ) : null}

        {/* ----- 2. The bill ----- */}
        {step === 'bill' ? (
          <>
            <h3 id="discharge-title">The bill</h3>
            {statement === undefined ? <p className={styles.muted}>Loading…</p> : null}
            {statement === null ? (
              <p className={styles.muted}>
                The bill could not be read. Check the internet and try again.
              </p>
            ) : null}
            {statement ? (
              <div className={payStyles.flowBill}>
                {hasBill ? (
                  (statement.bills ?? []).map((bill) => (
                    <p key={bill.id}>
                      <span>Bill, {when(bill.at)}</span>
                      <b>{naira(bill.total)}</b>
                    </p>
                  ))
                ) : (
                  <p className={styles.muted}>No bill has been prepared for this stay yet.</p>
                )}
                {sumOf((statement.medicines ?? []).map((m) => m.amount)) > 0 ? (
                  <p>
                    <span>Medicines given, not yet on a bill</span>
                    <b>{naira(sumOf((statement.medicines ?? []).map((m) => m.amount)))}</b>
                  </p>
                ) : null}
                <p>
                  <span>Billed</span>
                  <b>{naira(statement.billed ?? 0)}</b>
                </p>
                <p>
                  <span>Paid and deposits</span>
                  <b>{naira(statement.paid ?? 0)}</b>
                </p>
                <p className={owed > 0 ? payStyles.flowOwed : payStyles.flowSettled}>
                  <span>{owed > 0 ? 'Still owed' : 'Nothing owed'}</span>
                  <b>{owed > 0 ? naira(owed) : naira(0)}</b>
                </p>
              </div>
            ) : null}
            {statement && refusedForDesk ? (
              <p className={styles.muted}>
                {!hasBill
                  ? 'No bill has been prepared yet. Ask the doctor to send it first.'
                  : 'There is still money owing on this stay. The patient has to finish paying first.'}
              </p>
            ) : null}
            <div className={payStyles.flowButtons}>
              <button type="button" className={styles.button} onClick={onClose}>
                Cancel
              </button>
              {statement && !refusedForDesk && owed <= 0 ? (
                <button
                  type="button"
                  className={`${styles.button} ${styles.primary}`}
                  onClick={() => {
                    setOnCredit(false)
                    setStep('pin')
                  }}
                >
                  Complete the discharge
                </button>
              ) : null}
              {statement && mayCredit && owed > 0 ? (
                <button
                  type="button"
                  className={`${styles.button} ${styles.primary}`}
                  onClick={() => {
                    setOnCredit(true)
                    setStep('pin')
                  }}
                >
                  Discharge on credit
                </button>
              ) : null}
            </div>
          </>
        ) : null}

        {/* ----- 3. The PIN, last ----- */}
        {step === 'pin' ? (
          <>
            <h3 id="discharge-title">Type your PIN</h3>
            <p className={styles.muted}>
              {onCredit
                ? `${naira(owed)} stays owed after the discharge.`
                : 'Your PIN confirms the discharge.'}
            </p>
            <CodeBoxes
              length={PIN_LENGTH}
              value={pin}
              onChange={setPin}
              onComplete={confirm}
              secret
              label="Your PIN"
              autoFocus
            />
            {problem ? <p className={payStyles.flowProblem}>{problem}</p> : null}
            <div className={payStyles.flowButtons}>
              <button type="button" className={styles.button} onClick={onClose} disabled={busy}>
                Cancel
              </button>
              <button
                type="button"
                className={`${styles.button} ${styles.primary}`}
                onClick={() => confirm(pin)}
                disabled={busy || pin.length !== PIN_LENGTH}
              >
                {busy ? 'Checking…' : 'Discharge'}
              </button>
            </div>
          </>
        ) : null}
      </div>
    </div>
  )
}
