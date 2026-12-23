/*
 * Opening a record, which the database writes in the activity log, and
 * saying so when the opening is too old.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: read a record without opening it first.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { isOldOpening } from './opening'

// ===== 2. Open, then read =====
// When the record on screen was last opened, by this device's clock (only the difference is
// used, so a wrong clock does not matter).
let openedAt = 0
const TWELVE_HOURS = 12 * 60 * 60 * 1000

// Opening the record page: "this person opened this record, now" (logged
// by the database), and when, for the screen's 12 hours (openingIsOld).
export async function openRecord(client: SupabaseClient, patientId: number): Promise<boolean> {
  const { error } = await client.rpc('open_record', { patient: patientId })
  if (error) console.warn(`Record for patient ${patientId} could not be opened: ${error.code}`)
  else openedAt = Date.now()
  return !error
}

// Is the record on screen past its 12 hours? Then the database answers its
// reads with nothing, and a read again would put empty lists on the screen
// (no medicines, no notes) for a patient who has them. So the screens keep
// what they last read and say they have stopped updating (request 248).
// Ten minutes early, so a slow read never lands on the edge.
export function openingIsOld(): boolean {
  return openedAt > 0 && Date.now() - openedAt > TWELVE_HOURS - 10 * 60 * 1000
}

// ===== 2a. A save that meets an old opening =====
// A record may be written only within 12 hours of opening it, and every
// opening goes in the activity log first. A save past that is refused by
// the database. Anthony, 2026-11-26 (request 252): "We want to only do the
// things that will keep the data trustworthy... redirect the page, the
// staff to go over it again." So the save is NOT tried again by itself:
// it says it was not saved, and the screen sends the person to open the
// record again (2b), so they see the latest and enter it again themselves.
// (From 2026-11-25 to 26 it opened the record again by itself; undone.)
//   run: does the save once, and says whether it wrote (an update that the
//        database may not make answers no row and no error, so it is read
//        back; without that the screen said "Saved" with nothing written).
type Attempt = { error: { code?: string; message?: string } | null; wrote: boolean }

export async function saveAndCheck(
  run: () => Promise<Attempt>,
): Promise<Attempt & { oldOpening: boolean }> {
  const attempt = await run()
  const oldOpening = isOldOpening(attempt.error) || (!attempt.error && !attempt.wrote)
  if (oldOpening) announceOldOpening()
  return { ...attempt, oldOpening }
}

// ===== 2b. Tell the record screen to send the person back =====
// The record page listens for this and shows "Open the record again".
export const OLD_OPENING_EVENT = 'rhema-old-opening'
function announceOldOpening() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(OLD_OPENING_EVENT))
}
