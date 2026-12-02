/*
 * app/debts/_parts/DebtView.tsx: one debt in full, and "Write off the debt".
 *
 * Why: Anthony, 2026-12-02 (request 276): "the system shows the name, the
 * information of the person, what the person bought, what the person is owing,
 * when, the time and date, what they took, everything detail as to why they are
 * owing... a button to cancel their debt" ("Write off the debt"). "You make the
 * payments, bill settled... the same with prescription and whatever that was
 * previously given."
 *
 * Take payment opens the patient's own record, where bills, prescriptions and
 * lab tests are already paid. A debt paid there leaves the list by itself.
 *
 * Never: keep the PIN after it is sent. Write off only when the PIN is right.
 */
'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import styles from '../debts.module.css'
import FloatingWindow from '@/components/confirm/FloatingWindow'
import windowStyles from '@/components/confirm/FloatingWindow.module.css'
import CodeBoxes from '@/components/auth/CodeBoxes'
import { PIN_LENGTH } from '@/lib/auth/config'
import { useAuth, type StaffMember } from '@/lib/auth/session'
import {
  canWriteOff,
  KIND_WORDS,
  loadDebt,
  STATE_WORDS,
  WRITE_OFF_REASONS,
  writeOff,
  type DebtDetail,
} from '@/lib/debts/debts'
import { naira } from '@/lib/history/history'
import { HOSPITAL_TIME_ZONE } from '@/lib/time/zone'

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', {
    timeZone: HOSPITAL_TIME_ZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

const OTHER = 'Other'

export default function DebtView({
  client,
  staff,
  patientId,
  onBack,
}: {
  client: SupabaseClient
  staff: StaffMember
  patientId: number
  onBack: () => void
}) {
  const auth = useAuth()
  const [debt, setDebt] = useState<DebtDetail | null | undefined>(undefined)
  const [offering, setOffering] = useState(false)
  const [reason, setReason] = useState(WRITE_OFF_REASONS[0])
  const [typed, setTyped] = useState('')
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    let current = true
    void loadDebt(client, patientId).then((found) => {
      if (current) setDebt(found)
    })
    return () => {
      current = false
    }
  }, [client, patientId])

  const reasonWords = reason === OTHER ? typed.trim() : reason

  async function confirm(code: string) {
    if (busy || code.length !== PIN_LENGTH || reasonWords.length < 3) return
    setBusy(true)
    setProblem(null)
    const answer = await writeOff(client, patientId, reasonWords, code)
    setBusy(false)
    setPin('')
    if (answer.done) {
      onBack()
      return
    }
    if (answer.signOut) {
      await auth.signOut()
      return
    }
    setProblem(answer.words)
  }

  return (
    <div className={styles.detail}>
      <button className={styles.back} onClick={onBack}>
        ← Back to the list
      </button>
      {debt === undefined ? <p className={styles.muted}>Loading…</p> : null}
      {debt === null ? (
        <p className={styles.muted}>
          This debt could not be read. Check the internet and try again.
        </p>
      ) : null}
      {debt ? (
        <>
          <h3 className={styles.who}>{debt.full_name}</h3>
          <p className={styles.muted}>
            {debt.patient_number}
            {debt.phone ? ` · ${debt.phone}` : ''}
            {debt.state !== 'none' ? ` · ${STATE_WORDS[debt.state]}` : ''}
          </p>
          {debt.owed > 0 ? (
            <p className={styles.bigOwed}>
              Owes <b>{naira(debt.owed)}</b>
            </p>
          ) : (
            <p className={styles.settled}>The balance is cleared. This name leaves the list.</p>
          )}

          <h4>What is owed</h4>
          <div className={styles.items}>
            {debt.items.map((item) => (
              <p key={`${item.kind}-${item.id}`}>
                <span>
                  <b>{KIND_WORDS[item.kind]}</b> · {item.words}
                  <small>{when(item.at)}</small>
                </span>
                <b>{naira(item.amount)}</b>
              </p>
            ))}
          </div>

          <h4>What was paid</h4>
          <div className={styles.items}>
            {debt.payments.length === 0 ? <p className={styles.muted}>No payment yet.</p> : null}
            {debt.payments.map((pay, index) => (
              <p key={index}>
                <span>
                  {pay.purpose} · {pay.mode}
                  <small>{when(pay.at)}</small>
                </span>
                <b>{naira(pay.amount)}</b>
              </p>
            ))}
          </div>

          <div className={styles.buttons}>
            {debt.owed > 0 ? (
              <Link
                className={`${styles.button} ${styles.primary}`}
                href={`/patients/?p=${debt.patient_id}`}
              >
                Take payment
              </Link>
            ) : null}
            {debt.owed > 0 && canWriteOff(staff) ? (
              <button className={styles.button} onClick={() => setOffering(true)}>
                Write off the debt
              </button>
            ) : null}
          </div>

          {/* The write off is a floating window: why, the reason, then the PIN. */}
          {offering ? (
            <FloatingWindow
              title="Write off the debt?"
              why={`${debt.full_name} owes ${naira(debt.owed)}. Writing it off means the hospital accepts it will not be paid. It is kept on record as written off, with your name and the reason. Nothing is deleted.`}
              onClose={() => (busy ? undefined : setOffering(false))}
            >
              <p className={windowStyles.why}>Why is it being written off?</p>
              <div className={windowStyles.choices}>
                {[...WRITE_OFF_REASONS, OTHER].map((words) => (
                  <button
                    key={words}
                    type="button"
                    className={reason === words ? windowStyles.choiceOn : windowStyles.choice}
                    onClick={() => setReason(words)}
                  >
                    {words}
                  </button>
                ))}
              </div>
              {reason === OTHER ? (
                <input
                  className={windowStyles.input}
                  placeholder="Type the reason"
                  maxLength={160}
                  value={typed}
                  onChange={(event) => setTyped(event.target.value)}
                  aria-label="The reason"
                />
              ) : null}
              <p className={windowStyles.why}>Type your PIN to confirm.</p>
              <CodeBoxes
                length={PIN_LENGTH}
                value={pin}
                onChange={setPin}
                onComplete={confirm}
                secret
                label="Your PIN"
              />
              {problem ? <p className={windowStyles.problem}>{problem}</p> : null}
              <div className={windowStyles.buttons}>
                <button
                  className={windowStyles.button}
                  onClick={() => setOffering(false)}
                  disabled={busy}
                >
                  Cancel
                </button>
                <button
                  className={`${windowStyles.button} ${windowStyles.danger}`}
                  onClick={() => confirm(pin)}
                  disabled={busy || pin.length !== PIN_LENGTH || reasonWords.length < 3}
                >
                  {busy ? 'Checking…' : 'Write off'}
                </button>
              </div>
            </FloatingWindow>
          ) : null}
        </>
      ) : null}
    </div>
  )
}
