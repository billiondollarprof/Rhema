/*
 * The warning that a phone number is already registered.
 *
 * Why: lifted out of a page that had grown past 500 lines (request 363, 2026-12-23).
 *      It draws and tells the page; the page keeps the data and the saving.
 * Never: read or save anything by itself.
 */
'use client'

import type { useRouter } from 'next/navigation'
import styles from '../../_parts/patients.module.css'
import findStyles from '../../_parts/find.module.css'
import { lastSeenWords } from '../../_parts/PatientDetail'
import { type PatientResult } from '@/lib/patients/patients'

export function SamePhone({
  matches,
  router,
  busy,
  save,
}: {
  matches: PatientResult[]
  router: ReturnType<typeof useRouter>
  busy: boolean
  save: (skipCheck?: boolean) => Promise<void>
}) {
  return (
    <div className={findStyles.warn} role="alert">
      <b>This phone number is already registered</b>
      <p className={styles.muted}>Use this patient, unless it is someone else on the same phone.</p>
      {matches.map((match) => (
        <div
          key={match.id}
          className={`${findStyles.result} ${findStyles.match}`}
          style={{ cursor: 'default' }}
        >
          <div>
            <b>{match.full_name}</b>
            <small>
              {match.patient_number} · {match.phone}
            </small>
            <small>Last seen: {lastSeenWords(match.last_seen)}</small>
          </div>
          <button
            className={`${styles.button} ${styles.primary}`}
            onClick={() => router.push(`/patients/?p=${match.id}`)}
          >
            Use this patient
          </button>
        </div>
      ))}
      <div className={styles.buttons}>
        <button className={styles.button} disabled={busy} onClick={() => save(true)}>
          No, register a new patient
        </button>
      </div>
    </div>
  )
}
