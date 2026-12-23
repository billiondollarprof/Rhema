/*
 * The result is saved: send the patient on.
 *
 * Why: lifted out of a page that had grown past 500 lines (request 363, 2026-12-23).
 *      It draws and tells the page; the page keeps the data and the saving.
 * Never: read or save anything by itself.
 */
'use client'

import type { SupabaseClient } from '@supabase/supabase-js'
import Link from 'next/link'
import styles from '../../_parts/lab.module.css'
import resultStyles from '../../_parts/results.module.css'
import { type LabRequest } from '@/lib/lab/lab'
import { TellPatient } from './TellPatient'

export function ResultSaved({
  patientName,
  stillPending,
  request,
  client,
  donePatientId,
}: {
  patientName: string
  stillPending: string[]
  request: LabRequest | null | undefined
  client: SupabaseClient
  donePatientId: number | null
}) {
  return (
    <div className={styles.card}>
      <p className={styles.good}>Saved to {patientName}&apos;s record.</p>
      {stillPending.length > 0 ? (
        <p className={resultStyles.warning}>
          Pending results: {stillPending.join(', ')}. Open this request again from the lab list when
          they are ready.
        </p>
      ) : null}
      <p className={styles.muted}>
        {request
          ? `${request.requester?.full_name ?? 'The person who asked'} has been told ${stillPending.length > 0 ? 'these results are' : 'the result is'} ready.`
          : 'Nobody was alerted, because nobody asked for it.'}{' '}
        Every doctor and nurse who opens the record sees it.
      </p>
      {/* ----- Send the patient on (request 209b): the patient's card
                has Send to room, so the patient goes back to the doctor or
                anywhere else. ----- */}
      {/* Results ready the same day (request 323): the lab scientist
                tells an outpatient by message. A later day goes by itself. */}
      {request && stillPending.length === 0 ? (
        <TellPatient client={client} requestId={request.id} />
      ) : null}
      <div className={styles.buttons}>
        {/* On paper for the patient (request 309b). */}
        {request ? (
          <Link className={styles.button} href={`/lab/print/?r=${request.id}`}>
            Print results
          </Link>
        ) : null}
        {donePatientId ? (
          <Link
            className={`${styles.button} ${styles.primary}`}
            href={`/patients/?p=${donePatientId}`}
          >
            Send patient to a room
          </Link>
        ) : null}
        <Link className={styles.button} href="/">
          Back to the lab list
        </Link>
      </div>
    </div>
  )
}
