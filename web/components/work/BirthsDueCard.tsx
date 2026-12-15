/*
 * components/work/BirthsDueCard.tsx: Due for birth, on Home for the nurses
 * and the admin (requests 323 to 325, 2026-12-15).
 *
 * Why: Anthony's design. Every mother due in the next 30 days, or past her
 * due date with no birth recorded, the nearest first. Any nurse may
 * deliver a baby, so every nurse sees the whole list (no midwife role).
 * Each line shows the days left, the probable date, and the nurse who
 * last saw her at antenatal; a tap opens her record, where Baby born is.
 *
 * Never: show more than the name, number and dates here. The rest is in
 * the record, which logs every opening.
 */
'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { StaffMember } from '@/lib/auth/session'
import { recall, remember } from '@/lib/cache/memory'
import { onChange } from '@/lib/live/changes'
import { dayWords, dueWords, loadBirthsDue, type DueMother } from '@/lib/record/births'
import styles from './work.module.css'

// ===== 1. The card =====
export default function BirthsDueCard({
  client,
  staff,
}: {
  client: SupabaseClient
  staff: StaffMember
}) {
  const shown = staff.role === 'nurse' || staff.role === 'admin'
  // The last list shown, at once, while a fresh one loads.
  const [mothers, setMothers] = useState<DueMother[] | null>(() => recall(staff.id, 'births-due'))

  const load = useCallback(async () => {
    const found = await loadBirthsDue(client)
    // No network, or not allowed: what is showing stays.
    if (found) setMothers(remember(staff.id, 'births-due', found))
  }, [client, staff.id])

  // Load now, then every 5 minutes, and at once when anything is saved.
  useEffect(() => {
    if (!shown) return
    const first = window.setTimeout(() => void load(), 0)
    const timer = window.setInterval(() => void load(), 300000)
    const stop = onChange(client, 'records', () => void load())
    return () => {
      stop()
      window.clearTimeout(first)
      window.clearInterval(timer)
    }
  }, [shown, load, client])

  // Nobody due: no card, so the page stays quiet.
  if (!shown || !mothers || mothers.length === 0) return null

  return (
    <div className={styles.card} id="births-due">
      <h3>
        Due for birth
        <span className={styles.count}>{mothers.length}</span>
      </h3>
      <div className={styles.queue}>
        {mothers.map((mother) => (
          <div key={mother.pregnancy_id} className={styles.entry}>
            <div className={styles.entryTop}>
              <div>
                <b>{mother.full_name}</b>
                <small>{mother.patient_number}</small>
                <small className={mother.days_left < 0 ? styles.note : undefined}>
                  {dueWords(mother.days_left)} · {dayWords(mother.due_on)}
                </small>
                {mother.midwife_name ? <small>Last seen by {mother.midwife_name}</small> : null}
              </div>
              <Link className={styles.button} href={`/patients/record/?p=${mother.mother_id}`}>
                Open record
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
