/*
 * lib/offline/outbox.ts: things saved on this device while the network was
 * down, waiting to be sent (request 128, step 3).
 *
 * Why: Anthony, 2026-11-02: "if the network is poor, the system should say
 * so, that patient is registering, and that they can continue doing other
 * things... the system will be saving the patient information in the
 * background... when the network is back, the system just automatically
 * push it to server." And for notes and vital signs: "The thing should
 * show that it has not saved. But let it save."
 *
 * What waits here, as plain text only (never a file or a picture):
 *   register   a new patient from Register patient
 *   record     one medical record entry (a note, a reading, an allergy...)
 *   message    a message to a room (its key makes a resend the same one)
 *   family     a new family with its first member, saved together
 *              (request 230d, 2026-11-20: what was saved "keep trying
 *              until it uploads")
 * The sender (components/offline/OutboxSender) sends them when it can.
 * The database's double tap guard and a check before each resend make sure
 * nothing is saved twice.
 *
 * Kept per person on this device. It is NOT wiped at sign out (request 224,
 * 2026-11-17: no lost data): it is sent when that person signs in here again.
 *
 * After an entry reaches the server, it stays here only as a small note
 * (sent) until the server has also been told when it was first saved on
 * this device, so History can show both times (request 296, 2026-12-08).
 *
 * Never: keep anything here after it is sent and its time is told.
 */

import { serverNow } from '../time/serverTime'

// ===== 1. Shapes =====
export type OutboxTask =
  | {
      id: string
      kind: 'family'
      created: number
      label: string
      family: Record<string, unknown>
      member: Record<string, unknown> & { full_name: string }
      failed?: string
      // When it was saved here, on the corrected clock (request 296).
      savedAt?: number
      // Reached the server; only the saved time is still to be told.
      sent?: { table: string; rid: string }
    }
  | {
      id: string
      kind: 'register'
      created: number
      label: string
      values: Record<string, unknown>
      failed?: string
      // When it was saved here, on the corrected clock (request 296).
      savedAt?: number
      // Reached the server; only the saved time is still to be told.
      sent?: { table: string; rid: string }
    }
  | {
      id: string
      kind: 'record'
      created: number
      label: string
      patientId: number
      table: string
      values: Record<string, unknown>
      failed?: string
      // When it was saved here, on the corrected clock (request 296).
      savedAt?: number
      // Reached the server; only the saved time is still to be told.
      sent?: { table: string; rid: string }
    }
  | {
      id: string
      kind: 'message'
      created: number
      label: string
      // Null with toEveryone for General (request 142). Older tasks on a
      // device have no toEveryone, replyTo or mention, and send as before.
      toKind: string | null
      toRoom: number | null
      toEveryone?: boolean
      replyTo?: number | null
      mention?: string | null
      body: string
      clientKey: string
      failed?: string
      // When it was saved here, on the corrected clock (request 296).
      savedAt?: number
      // Reached the server; only the saved time is still to be told.
      sent?: { table: string; rid: string }
    }

export const OUTBOX_CHANGED = 'rhema-outbox-changed'

function key(staffId: string) {
  return `rhema-outbox-${staffId}`
}

// ===== 2. Read and write, never crashing in a private window =====
export function readOutbox(staffId: string): OutboxTask[] {
  try {
    return JSON.parse(localStorage.getItem(key(staffId)) ?? '[]') as OutboxTask[]
  } catch {
    return []
  }
}

function writeOutbox(staffId: string, tasks: OutboxTask[]) {
  try {
    if (tasks.length) localStorage.setItem(key(staffId), JSON.stringify(tasks))
    else localStorage.removeItem(key(staffId))
  } catch {
    // Storage full or blocked: the task stays only in this page's memory.
  }
  window.dispatchEvent(new Event(OUTBOX_CHANGED))
}

// The two kinds as callers write them, before an id and a time are added.
type NewTask =
  | {
      kind: 'family'
      label: string
      family: Record<string, unknown>
      member: Record<string, unknown> & { full_name: string }
    }
  | { kind: 'register'; label: string; values: Record<string, unknown> }
  | {
      kind: 'record'
      label: string
      patientId: number
      table: string
      values: Record<string, unknown>
    }
  | {
      kind: 'message'
      label: string
      toKind: string | null
      toRoom: number | null
      toEveryone?: boolean
      replyTo?: number | null
      mention?: string | null
      body: string
      clientKey: string
    }

export function addToOutbox(staffId: string, task: NewTask) {
  const full = {
    ...task,
    id: crypto.randomUUID(),
    created: Date.now(),
    savedAt: serverNow().getTime(),
  } as OutboxTask
  writeOutbox(staffId, [...readOutbox(staffId), full])
}

export function removeFromOutbox(staffId: string, id: string) {
  writeOutbox(
    staffId,
    readOutbox(staffId).filter((task) => task.id !== id),
  )
}

export function markFailed(staffId: string, id: string, why: string) {
  writeOutbox(
    staffId,
    readOutbox(staffId).map((task) => (task.id === id ? { ...task, failed: why } : task)),
  )
}

// The entry reached the server as this row; only its saved time is left
// to tell (request 296). The note keeps no patient details: the values, the
// family and the label (a registered patient's name) are emptied.
export function markSent(staffId: string, id: string, sent: { table: string; rid: string }) {
  writeOutbox(
    staffId,
    readOutbox(staffId).map((task) => {
      if (task.id !== id) return task
      const note = { ...task, sent, label: '' } as OutboxTask & Record<string, unknown>
      if ('values' in note) note.values = {}
      if ('family' in note) note.family = {}
      if ('member' in note) note.member = { full_name: '' }
      return note as OutboxTask
    }),
  )
}

// Not used at sign out any more (request 224); kept for a deliberate clear.
export function wipeOutbox(staffId: string) {
  try {
    localStorage.removeItem(key(staffId))
  } catch {
    // Nothing to wipe.
  }
}

// ===== 3. Was this a network failure, not a refusal? =====
// supabase-js reports a dropped connection as an error with no database
// code, whose message mentions fetch. A refusal always carries a code.
export function isNetworkFailure(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true
  // The PIN lock is on in the database (request 328): the save waits here,
  // like a save with no network, and goes once the PIN is typed.
  if (error.code === 'PT423') return true
  return !error.code && /fetch|network|load failed/i.test(error.message ?? '')
}
