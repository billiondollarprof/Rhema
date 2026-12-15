/*
 * components/shell/MaintenanceNotice.tsx: a short strip at the top of every
 * screen before and during a planned short maintenance.
 *
 * Why: Anthony, 2026-12-15: "put a notification on the screen... so they
 * know if they experience a pause, so they can refresh. After that time the
 * notification disappears." The times and words live in
 * lib/maintenance/maintenance.ts.
 *
 * Never: block the screen, or stay after the window ends.
 */
'use client'

import { useEffect, useState } from 'react'
import { maintenanceWords } from '@/lib/maintenance/maintenance'
import styles from './AppShell.module.css'

export default function MaintenanceNotice() {
  // ===== 1. The words for now, checked again every minute =====
  const [words, setWords] = useState<string | null>(null)
  useEffect(() => {
    const look = () => setWords(maintenanceWords(new Date()))
    look()
    const timer = window.setInterval(look, 60_000)
    return () => window.clearInterval(timer)
  }, [])

  // ===== 2. The strip, or nothing =====
  if (!words) return null
  return (
    <p className={styles.maintenance} role="status">
      {words}
    </p>
  )
}
