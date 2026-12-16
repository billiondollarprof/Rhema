/*
 * lib/pin/pin.ts: the words for a PIN the database refused (request 334).
 *
 * Why: Admit, Stop messages, Pregnancy ended another way, Cancel this bill,
 * Cancel this lab result, Disconnect Google Drive and switching a message on
 * or off all ask for the person's PIN first (Anthony, 2026-12-16: "They all
 * need the PIN, actually"). The database checks it and answers 'wrong_pin',
 * 'no_pin' or 'locked'. This turns those answers into one set of words, so
 * every window says the same thing.
 *
 * Never: check the PIN here. Only the database checks it.
 */

// ===== 1. The answer a PIN window works with =====
// null: it worked. 'locked': five wrong PINs, so sign in again (as the lock
// screen does). Any other string: the words to show in the window.
export type PinResult = null | 'locked' | string

// ===== 2. A refused PIN, in words =====
// Answers null when the database did not refuse the PIN, so the caller goes
// on to read the action's own answer.
export function pinRefusal(data: unknown): PinResult {
  if (data === 'locked') return 'locked'
  if (data === 'wrong_pin') return 'That PIN is not right. Try again.'
  if (data === 'no_pin') return 'You have not set a PIN yet. Set one first.'
  return null
}
