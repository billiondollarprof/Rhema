/*
 * What this device remembers about the shift questions.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: decide who is on shift: the database does.
 */
'use client'

export type Window = 'end' | 'extend' | 'signout' | null

// ===== 1. What this device remembers, per person =====
// The end of the open shift (so a shift that ran out while the app was shut
// still signs them out), and since when they have had no shift.
export const endKey = (id: string) => `rhema-shift-end-${id}`
export const askKey = (id: string) => `rhema-shift-ask-${id}`

export function readTime(key: string): number | null {
  try {
    const value = Number(localStorage.getItem(key))
    return value > 0 ? value : null
  } catch {
    return null
  }
}

export function writeTime(key: string, value: number | null) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, String(value))
  } catch {
    // No storage: the shift still works; only the reminders are lost.
  }
}
