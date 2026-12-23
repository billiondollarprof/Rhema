/*
 * A prescription being written, as data.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: call the database.
 */
'use client'

// The Front Desk and the Pharmacy at once (the default), or the Front Desk
// only: the Pharmacy then gets it once it is paid. Never straight to the
// Pharmacy (request 233, 2026-11-20: "There's no time you will send... straight
// to pharmacy without it sending to front desk").
export type SendTo = 'both' | 'front_desk'

// ===== 1. What the doctor types for one drug, kept as text until sent =====
export type Draft = {
  // A number that stays with this drug, so removing one block never mixes up
  // what was typed in the others.
  key: number
  drug: string
  strength: string
  dose: string
  how_often: string
  days: string
  quantity: string
  note: string
  // The price in naira, set by the doctor (request 235); empty: the Front
  // Desk prices it. Older drafts have none.
  price?: string
}

export const EMPTY: Omit<Draft, 'key'> = {
  drug: '',
  strength: '',
  dose: '',
  how_often: '',
  days: '',
  quantity: '',
  note: '',
  price: '',
}
