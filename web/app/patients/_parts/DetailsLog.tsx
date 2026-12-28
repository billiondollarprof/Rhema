/*
 * app/patients/_parts/DetailsLog.tsx: "Name and details log" on the patient's
 * page: what they were registered with, and each edit since.
 *
 * Why: Anthony, 2026-12-27 (request 373): "in case I want to go back to check
 * from date of registration, you'll be able to check logs and see. This was
 * the first name that person you registered with and date of birth... this was
 * what changed."
 *
 * Seen by the Front Desk and by anybody with admin access. The database
 * decides (public.patient_details_log); for anybody else nothing shows.
 *
 * Never: let anybody change the log from here.
 */
'use client'

import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import ChangedLines from './ChangedLines'
import findStyles from './find.module.css'
import styles from './log.module.css'
import {
  changedLines,
  detailWords,
  EDITS_ALLOWED,
  loadDetailsLog,
  type DetailsLog as Log,
} from '@/lib/patients/edits'
import { HOSPITAL_TIME_ZONE } from '@/lib/time/zone'

// "3 Jan 2027, 10:42"
function when(isoTime: string): string {
  return new Date(isoTime).toLocaleString('en-GB', {
    timeZone: HOSPITAL_TIME_ZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function DetailsLog({
  client,
  patientId,
}: {
  client: SupabaseClient
  patientId: number
}) {
  const [log, setLog] = useState<Log | null>(null)
  useEffect(() => {
    let current = true
    void loadDetailsLog(client, patientId).then((found) => {
      if (current) setLog(found)
    })
    return () => {
      current = false
    }
  }, [client, patientId])

  // Not loaded, offline, or not for this person: nothing rather than a guess.
  if (!log) return null
  const first = log.registered_with
  return (
    <div className={findStyles.factGroup}>
      <h3>Name and details log</h3>
      <ol className={styles.log}>
        <li>
          <b>Registered{log.registered_by ? ` by ${log.registered_by}` : ''}</b>
          <small>{when(log.registered_at)}</small>
          <p>
            {[
              first.full_name,
              detailWords('date_of_birth', first.date_of_birth),
              detailWords('sex', first.sex),
            ].join(' · ')}
          </p>
        </li>
        {log.edits.map((edit) => (
          <li key={edit.edit_no}>
            <b>
              Edit {edit.edit_no} of {EDITS_ALLOWED} by {edit.edited_by}
            </b>
            <small>{when(edit.edited_at)}</small>
            <ChangedLines lines={changedLines(edit.was, edit.became)} />
          </li>
        ))}
      </ol>
    </div>
  )
}
