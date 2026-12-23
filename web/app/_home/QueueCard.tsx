/*
 * app/_home/QueueCard.tsx: the queue card on Home (the demo's queue()).
 *
 * Who sees which part of the queue, as in the demo:
 *   Front Desk, Admin       every patient in the hospital now; Has left
 *                           ends a visit with the time (request 140)
 *   Doctor, Nurse, Matron   their own room only; Call in, then Finish visit
 *   Pharmacy                patients at the pharmacy; Mark dispensed
 *   Laboratory              patients at the lab; Finished at the lab
 * The database still decides what anybody can read at all (RLS); this only
 * picks which part of that to show.
 *
 * Changes show on screen at once and save behind (optimistic), and come
 * back if the save fails.
 *
 * Calling in the next patient ends the visit of the one before, in the
 * database (requests 140 and 147).
 *
 * A waiting patient also shows how long they have waited (Anthony's pick
 * (a), 2026-10-29).
 *
 * Never: show the medical record here. Name, number, category, room, the
 * note and the status only.
 */
'use client'

import { HOSPITAL_TIME_ZONE } from '@/lib/time/zone'
import Link from 'next/link'
import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import styles from './home.module.css'
import cardStyles from './cards.module.css'
import type { StaffMember } from '@/lib/auth/session'
import { worksWithPatients } from '@/lib/auth/roles'
import { waitedSince } from '@/lib/patients/age'
import StayPill from '@/components/stay/StayPill'
import {
  CATEGORY_LABELS,
  STATUS_LABELS,
  markLeft,
  moveTo,
  type QueueEntry,
  type QueueStatus,
} from '@/lib/queue/queue'

type QueueCardProps = {
  client: SupabaseClient
  staff: StaffMember
  entries: QueueEntry[] | null
  onChanged: () => void
}

// ===== 1. Which part of the queue this person sees =====
function pick(staff: StaffMember, entries: QueueEntry[]) {
  const clinical = worksWithPatients(staff)
  if (clinical) {
    return {
      title: staff.room ? `Patient queue · ${staff.room.name}` : 'Patient queue',
      list: staff.room_id ? entries.filter((entry) => entry.room?.id === staff.room_id) : [],
      empty: staff.room_id
        ? 'No patients in your room right now.'
        : 'No room is set for you yet. Ask the admin to set your room.',
    }
  }
  if (staff.role === 'pharmacy') {
    return {
      title: 'Patients at the pharmacy',
      list: entries.filter((entry) => entry.room?.kind === 'pharmacy'),
      empty: 'Nobody is waiting at the pharmacy.',
    }
  }
  if (staff.role === 'laboratory') {
    return {
      title: 'Patients at the lab',
      list: entries.filter((entry) => entry.room?.kind === 'laboratory'),
      empty: 'Nobody is waiting at the lab.',
    }
  }
  return { title: 'Patients in the hospital now', list: entries, empty: 'No patients right now.' }
}

// ===== 2. The buttons each role gets on a queue entry =====
// 'left' is Has left (the Front Desk and admins), not a status of its own.
type Next = QueueStatus | 'left'

function buttonsFor(staff: StaffMember, status: QueueStatus): [string, Next, boolean][] {
  const role = staff.role
  if (worksWithPatients(staff)) {
    return status === 'waiting'
      ? [['Call in patient', 'in_consultation', true]]
      : [['Finish visit', 'done', true]]
  }
  if (role === 'front_desk' || role === 'admin') return [['Has left', 'left', false]]
  if (role === 'pharmacy') return [['Mark dispensed', 'done', true]]
  if (role === 'laboratory') return [['Finished at the lab', 'done', true]]
  return []
}

function since(isoTime: string) {
  return new Date(isoTime).toLocaleTimeString('en-GB', {
    timeZone: HOSPITAL_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
  })
}

// ===== 3. The card =====
export default function QueueCard({ client, staff, entries, onChanged }: QueueCardProps) {
  // Local changes shown at once, before the database confirms them.
  const [pending, setPending] = useState<Record<number, QueueStatus>>({})
  const [error, setError] = useState<string | null>(null)

  // Emergencies first, then urgent, then everybody by how long they have
  // waited (request 219c, as OpenMRS does).
  const rank = { emergency: 0, urgent: 1, normal: 2 }
  const all = (entries ?? [])
    .map((entry) => ({ ...entry, status: pending[entry.id] ?? entry.status }))
    .filter((entry) => entry.status !== 'done')
    .sort(
      (a, b) =>
        (rank[a.priority] ?? 2) - (rank[b.priority] ?? 2) ||
        a.created_at.localeCompare(b.created_at),
    )
  const { title, list, empty } = pick(staff, all)

  async function move(entry: QueueEntry, next: Next) {
    const status: QueueStatus = next === 'left' ? 'done' : next
    setError(null)
    setPending((now) => ({ ...now, [entry.id]: status }))
    const problem =
      next === 'left' ? await markLeft(client, entry.id) : await moveTo(client, entry.id, status)
    if (problem) setError(problem)
    setPending((now) => {
      const next = { ...now }
      delete next[entry.id]
      return next
    })
    onChanged()
  }

  return (
    <div className={styles.card} id="queue">
      <h3>
        {title} <span className={styles.count}>{entries ? list.length : '·'}</span>
      </h3>
      {error ? (
        <p className={styles.muted} style={{ color: 'var(--red)' }}>
          {error}
        </p>
      ) : null}
      <div className={styles.queue}>
        {entries && list.length === 0 ? <p className={styles.muted}>{empty}</p> : null}
        {list.map((entry) => (
          <div key={entry.id} className={styles.entry}>
            <div className={styles.entryTop}>
              <div>
                <b>{entry.patient?.full_name ?? 'Patient'}</b>
                <StayPill client={client} patientId={entry.patient_id} />
                <small>
                  {entry.patient?.patient_number} ·{' '}
                  {CATEGORY_LABELS[entry.patient?.category ?? ''] ?? entry.patient?.category} ·
                  since {since(entry.created_at)}
                  {entry.status === 'waiting' ? ` · waiting ${waitedSince(entry.created_at)}` : ''}
                </small>
                {entry.note ? <small className={styles.note}>Note: {entry.note}</small> : null}
              </div>
              <span className={cardStyles.badges}>
                {entry.priority === 'emergency' || entry.priority === 'urgent' ? (
                  <span className={cardStyles.priority} data-level={entry.priority}>
                    {entry.priority === 'emergency' ? 'Emergency' : 'Urgent'}
                  </span>
                ) : null}
                <span className={styles.status} data-status={entry.status}>
                  {STATUS_LABELS[entry.status]}
                </span>
              </span>
            </div>
            <small className={styles.muted}>{entry.room?.name}</small>
            <div className={styles.entryButtons}>
              {buttonsFor(staff, entry.status).map(([label, next, main]) => (
                <button
                  key={label}
                  className={`${styles.button} ${main ? styles.primary : ''}`}
                  disabled={entry.id in pending}
                  onClick={() => move(entry, next)}
                >
                  {label}
                </button>
              ))}
              {/* Open the patient's screen from the queue (Anthony, 2026-11-16:
                    "after calling in a patient, they should be able to click on
                    the patient and open the profile"). */}
              <Link className={styles.button} href={`/patients/?p=${entry.patient_id}`}>
                Open patient
              </Link>
              {/* Straight to the medical record, for doctors and nurses
                  (Anthony, 2026-11-16, request 213d). */}
              {staff.can_medical ? (
                <Link className={styles.button} href={`/patients/record/?p=${entry.patient_id}`}>
                  Medical record
                </Link>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
