/*
 * patients/_parts/MessagesCard.tsx: on the patient's file, whether the
 * patient gets the hospital's reminders and check-ins, and Stop or Start.
 *
 * Why: Anthony, 2026-12-14 (request 317): "if somebody say that they don't
 * want [messages], front desk should be able to switch it off. Admin should
 * also be able to switch it off for them." The patient can also stop them
 * from the message itself (Stop, or STOP by SMS); that shows here too.
 *
 * How: the database says what the file shows (public.patient_messages_state)
 * and whether this person may change it. Stop and Start ask first, in the
 * floating window. A stop belongs to the phone number, so everybody on a
 * shared family phone is stopped together; the window says so.
 *
 * Never: change it without the window; show the switch to anybody the
 * database does not allow.
 */
'use client'

import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import FloatingWindow from '@/components/confirm/FloatingWindow'
import windowStyles from '@/components/confirm/FloatingWindow.module.css'
import { HOSPITAL_TIME_ZONE } from '@/lib/time/zone'
import styles from './patients.module.css'

// ===== 1. What the database says =====
type State = {
  has_phone: boolean
  stopped: boolean
  how: 'whatsapp' | 'sms' | 'front_desk' | 'admin' | null
  changed_at: string | null
  can_change: boolean
}

const HOW_WORDS: Record<string, string> = {
  whatsapp: 'by the patient, on WhatsApp',
  sms: 'by the patient, by SMS',
  front_desk: 'by the Front Desk',
  admin: 'by the admin',
}

function dayWords(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: HOSPITAL_TIME_ZONE,
  })
}

// ===== 2. The card =====
export default function MessagesCard({
  client,
  patientId,
}: {
  client: SupabaseClient
  patientId: number
}) {
  const [state, setState] = useState<State | null>(null)
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const load = useCallback(async () => {
    const { data, error } = await client.rpc('patient_messages_state', { patient: patientId })
    if (!error && data) setState(data as State)
  }, [client, patientId])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timer)
  }, [load])

  async function change() {
    if (!state) return
    setBusy(true)
    setProblem(null)
    const { data, error } = await client.rpc('set_patient_messages', {
      patient: patientId,
      stop: !state.stopped,
    })
    setBusy(false)
    if (error || (data !== 'stopped' && data !== 'started')) {
      setProblem('That did not save. Check the internet and try again.')
      return
    }
    setAsking(false)
    await load()
  }

  // Not loaded yet, or offline: show nothing rather than a guess.
  if (!state) return null

  const words = !state.has_phone
    ? 'No messages without a phone number.'
    : state.stopped
      ? `Turned off${state.how ? ` ${HOW_WORDS[state.how] ?? ''}` : ''}${state.changed_at ? ` on ${dayWords(state.changed_at)}` : ''}.`
      : 'Reminders and check-ins go to the phone above.'

  return (
    <div className={styles.factGroup}>
      <h3>Messages</h3>
      <p>
        <span
          className={
            state.stopped || !state.has_phone ? styles.tag : `${styles.tag} ${styles.tagBusy}`
          }
        >
          {state.stopped ? 'Stopped' : state.has_phone ? 'On' : 'No phone'}
        </span>{' '}
        {words}
      </p>
      {problem ? <p className={styles.error}>{problem}</p> : null}
      {state.can_change && state.has_phone ? (
        <div className={styles.dispenseRow}>
          <button type="button" className={styles.button} onClick={() => setAsking(true)}>
            {state.stopped ? 'Start messages' : 'Stop messages'}
          </button>
        </div>
      ) : null}

      {asking ? (
        <FloatingWindow
          title={state.stopped ? 'Start messages again?' : 'Stop messages to this patient?'}
          why={
            state.stopped
              ? 'Only when the patient asks for them. Reminders and check-ins go to this phone again. Everybody who shares this phone gets them again.'
              : 'No more reminders or check-ins go to this phone, by WhatsApp or SMS. Everybody who shares this phone stops getting them.'
          }
          onClose={() => (busy ? undefined : setAsking(false))}
        >
          <div className={windowStyles.buttons}>
            <button
              type="button"
              className={windowStyles.button}
              disabled={busy}
              onClick={() => setAsking(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className={`${windowStyles.button} ${windowStyles.primary}`}
              disabled={busy}
              onClick={() => void change()}
            >
              {busy ? 'Saving…' : state.stopped ? 'Yes, start' : 'Yes, stop'}
            </button>
          </div>
        </FloatingWindow>
      ) : null}
    </div>
  )
}
