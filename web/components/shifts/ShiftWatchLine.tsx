/*
 * components/shifts/ShiftWatchLine.tsx: on Home, for the admin and the
 * matron: ONE line that says who extended their shift, and opens the
 * Shifts page (request 346).
 *
 * Why: Anthony, 2026-12-17: the red cards on Home blocked the screen. "It
 * should have just been one line... Staffs who extended their shift. Then
 * when somebody click it, it opens a different section entirely... It
 * shouldn't block the screen." The cards, Decide, Allow and End shift now
 * live on /shifts/ (ShiftWatchCard).
 *
 * Only the admin sees extended shifts; the admin and the matron see the
 * learned patterns waiting for approval (the database checks both again).
 *
 * Never: show a name, or anything to decide, here. Never show a line when
 * there is nothing waiting.
 */
'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import styles from './shifts.module.css'
import type { StaffMember } from '@/lib/auth/session'
import { loadExtendedShifts, loadSuggestions } from '@/lib/shifts/shifts'

export default function ShiftWatchLine({
  client,
  staff,
}: {
  client: SupabaseClient
  staff: StaffMember
}) {
  const isAdmin = staff.can_admin
  const supervises = isAdmin || staff.role === 'matron'
  const [extended, setExtended] = useState(0)
  const [patterns, setPatterns] = useState(0)

  // ===== 1. Count them, now and every 30 seconds =====
  const load = useCallback(async () => {
    if (!supervises) return
    const [found, learned] = await Promise.all([
      isAdmin ? loadExtendedShifts(client) : Promise.resolve([]),
      loadSuggestions(client),
    ])
    setExtended(found.length)
    setPatterns(learned.length)
  }, [client, isAdmin, supervises])

  useEffect(() => {
    const first = window.setTimeout(() => void load(), 0)
    const timer = window.setInterval(() => void load(), 30_000)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(timer)
    }
  }, [load])

  if (!supervises || (extended === 0 && patterns === 0)) return null

  // ===== 2. The line =====
  return (
    <div className={styles.watch}>
      {extended > 0 ? (
        <Link href="/shifts/" className={styles.oneLine}>
          <span className={styles.pulse} aria-hidden="true" />
          <span className={styles.lineText}>
            {extended === 1
              ? '1 person extended their shift'
              : `${extended} people extended their shift`}
          </span>
          <span className={styles.lineGo}>Open</span>
        </Link>
      ) : null}
      {patterns > 0 ? (
        <Link href="/shifts/" className={`${styles.oneLine} ${styles.oneLineCalm}`}>
          <span className={styles.lineText}>
            {patterns === 1
              ? '1 shift pattern to approve'
              : `${patterns} shift patterns to approve`}
          </span>
          <span className={styles.lineGo}>Open</span>
        </Link>
      ) : null}
    </div>
  )
}
