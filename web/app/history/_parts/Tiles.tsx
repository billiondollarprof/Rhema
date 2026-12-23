/*
 * The small pieces of History: a number tile and rows of counts.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: call the database.
 */
'use client'

import { HOSPITAL_TIME_ZONE } from '@/lib/time/zone'
import styles from '../history.module.css'

// "14:05" today, or "Tue 14 Nov, 14:05" another day.
export function timeWords(iso: string): string {
  const at = new Date(iso)
  const today = at.toDateString() === new Date().toDateString()
  return at.toLocaleString('en-GB', {
    timeZone: HOSPITAL_TIME_ZONE,
    ...(today ? {} : { weekday: 'short', day: 'numeric', month: 'short' }),
    hour: '2-digit',
    minute: '2-digit',
  })
}

// One number with its label.
export function Tile({ label, value }: { label: string; value: number | undefined }) {
  return (
    <div className={styles.modeCard}>
      <span>{label}</span>
      <b>{value ?? 0}</b>
    </div>
  )
}

// A name and its number, one per line.
export function CountRows({ rows, empty }: { rows: [string, string][]; empty: string }) {
  if (rows.length === 0) return <p className={styles.muted}>{empty}</p>
  return (
    <div className={styles.rows}>
      {rows.map(([name, value]) => (
        <div key={name} className={styles.row}>
          <span className={styles.rowName}>{name}</span>
          <b className={styles.rowAmount}>{value}</b>
        </div>
      ))}
    </div>
  )
}
