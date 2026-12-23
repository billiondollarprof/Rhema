/*
 * The warning that this patient may already be registered.
 *
 * Why: lifted out of a page that had grown past 500 lines (request 363, 2026-12-23).
 *      It draws and tells the page; the page keeps the data and the saving.
 * Never: read or save anything by itself.
 */
'use client'

import type { useRouter } from 'next/navigation'
import { type CardFee } from '../../_parts/PatientForm'
import styles from '../../_parts/patients.module.css'
import findStyles from '../../_parts/find.module.css'
import { lastSeenWords } from '../../_parts/PatientDetail'
import { ageFrom } from '@/lib/patients/age'
import { type PatientDetails, type PatientResult } from '@/lib/patients/patients'

export function MaybeSame({
  matches,
  router,
  busy,
  save,
  waiting,
}: {
  matches: PatientResult[]
  router: ReturnType<typeof useRouter>
  busy: boolean
  save: (details: PatientDetails, cardFee: CardFee, skipCheck?: boolean) => Promise<void>
  waiting: { details: PatientDetails; fee: CardFee }
}) {
  return (
    <div className={findStyles.warn} role="alert">
      <b>This patient may already be registered</b>
      <p className={styles.muted}>
        Same name and date of birth. Open the existing patient to keep one record, unless this
        really is somebody else.
      </p>
      {matches.map((match) => (
        <div
          key={match.id}
          className={`${findStyles.result} ${findStyles.match}`}
          style={{ cursor: 'default' }}
        >
          <div>
            <b>{match.full_name}</b>
            <small>
              {match.patient_number} · {ageFrom(match.date_of_birth)}
              {match.phone ? ` · ${match.phone}` : ''}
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
        <button
          className={styles.button}
          disabled={busy}
          onClick={() => save(waiting.details, waiting.fee, true)}
        >
          No, register a new patient
        </button>
      </div>
    </div>
  )
}
