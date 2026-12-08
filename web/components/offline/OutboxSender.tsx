/*
 * components/offline/OutboxSender.tsx: sends what waited on this device
 * while the network was down, and keeps the device copy of recent patients
 * fresh (request 128, step 3).
 *
 * Why: Anthony, 2026-11-02: "when the network is back, the system just
 * automatically push it to server." And: "let them not say that the system
 * is slow, but let them understand that it's the network."
 *
 * When it tries: a few seconds after the app opens, the moment the device
 * says the network is back, and every 30 seconds. Before sending anything
 * again it checks the database does not already have it, so a reply lost
 * on the way never makes a double.
 *
 * What shows: a small pill, "2 entries are waiting for the network", only while something
 * waits. Tap it to see what. Anything the database refused (not a network
 * problem) says so, with Discard.
 *
 * After an entry arrives, the server is told when it was first saved on
 * the device (mark_offline_save), so History shows "saved on the device at
 * 10:02" beside the time it arrived (request 296, 2026-12-08). Until that
 * is told the task stays as a small note, not shown as waiting.
 *
 * Never: send something twice, or hide that something has not been sent.
 */
'use client'

import { announceChange } from '@/lib/live/changes'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import styles from './offline.module.css'
import {
  OUTBOX_CHANGED,
  isNetworkFailure,
  markFailed,
  markSent,
  readOutbox,
  removeFromOutbox,
  type OutboxTask,
} from '@/lib/offline/outbox'
import { refreshCopy } from '@/lib/offline/patientCopy'
import { refreshRecordCopy, sendOfflineViews } from '@/lib/offline/recordCopy'
import { CARD_COLUMNS } from '@/lib/patients/patients'

// The column holding when a row was saved, per table.
const TIME_COLUMN: Record<string, string> = { vital_signs: 'recorded_at' }

// ===== 1. Is it already saved? (a reply that got lost on the way) =====
// Answers the saved row's id, or null when it is not there yet.
async function findSaved(client: SupabaseClient, task: OutboxTask): Promise<string | null> {
  const since = new Date(task.created - 60_000).toISOString()
  // A message is checked by its key in the database itself.
  if (task.kind === 'message') return null
  // A new family: its first member, by this person, in a family, just now.
  if (task.kind === 'family') {
    const { data: me } = await client.auth.getSession()
    const { data } = await client
      .from('patients')
      .select('id')
      .eq('created_by', me.session?.user.id ?? '')
      .eq('full_name', String(task.member.full_name).trim().replace(/\s+/g, ' '))
      .not('family_id', 'is', null)
      .gte('created_at', since)
      .limit(1)
    return data && data.length ? String(data[0].id) : null
  }
  if (task.kind === 'register') {
    const { data } = await client
      .from('patients')
      .select('id')
      .eq('created_by', String(task.values.created_by))
      .eq('full_name', String(task.values.full_name))
      .gte('created_at', since)
      .limit(1)
    return data && data.length ? String(data[0].id) : null
  }
  // Every plain value must match, saved at or after the task was made.
  const plain = Object.fromEntries(
    Object.entries(task.values).filter(([, value]) => value !== null && typeof value !== 'object'),
  ) as Record<string, string | number | boolean>
  const { data } = await client
    .from(task.table)
    .select('id')
    .match(plain)
    .gte(TIME_COLUMN[task.table] ?? 'created_at', since)
    .limit(1)
  return data && data.length ? String(data[0].id) : null
}

// ===== 1b. Tell the server when it was saved on this device (request 296) =====
// Answers false when the network is still down, so it is tried again.
async function tellSavedTime(client: SupabaseClient, staffId: string, task: OutboxTask) {
  if (!task.sent) return true
  const savedAt = new Date(task.savedAt ?? task.created).toISOString()
  const { error } = await client.rpc('mark_offline_save', {
    tbl: task.sent.table,
    rid: task.sent.rid,
    saved_at: savedAt,
  })
  if (isNetworkFailure(error)) return false
  // Told, or refused (nothing to mark): either way nothing is left to do.
  removeFromOutbox(staffId, task.id)
  return true
}

// The entry is in, as this row: keep a note, then tell its saved time.
async function arrived(
  client: SupabaseClient,
  staffId: string,
  task: OutboxTask,
  table: string,
  rid: string | null,
) {
  if (!rid) {
    removeFromOutbox(staffId, task.id)
    return true
  }
  const sent = { table, rid }
  markSent(staffId, task.id, sent)
  return tellSavedTime(client, staffId, { ...task, sent })
}

// ===== 2. Send one; answers false when the network is still down =====
async function sendOne(client: SupabaseClient, staffId: string, task: OutboxTask) {
  // Already in: only its saved time is left to tell.
  if (task.sent) return tellSavedTime(client, staffId, task)
  // A message carries its own key: sending it again is the same message.
  if (task.kind === 'message') {
    // Tasks saved before General and tags (2026-11-04) use the old door.
    const newer = task.toEveryone !== undefined
    const { error } = newer
      ? await client.rpc('send_message_to', {
          to_kind: task.toKind,
          to_room: task.toRoom,
          to_everyone: task.toEveryone,
          body: task.body,
          client_key: task.clientKey,
          reply_to: task.replyTo ?? null,
          mention: task.mention ?? null,
        })
      : await client.rpc('send_message', {
          to_kind: task.toKind,
          to_room: task.toRoom,
          body: task.body,
          client_key: task.clientKey,
        })
    if (isNetworkFailure(error)) return false
    if (error) markFailed(staffId, task.id, 'Could not be sent. Open Messages and send it again.')
    else {
      removeFromOutbox(staffId, task.id)
      // Every open app fetches it at once (request 157).
      announceChange(client, 'messages')
    }
    return true
  }
  // A new family (request 230d): the family and its first member together.
  if (task.kind === 'family') {
    try {
      const found = await findSaved(client, task)
      if (found) return arrived(client, staffId, task, 'patients', found)
    } catch {
      return false
    }
    const { data, error } = await client.rpc('register_family', {
      family: task.family,
      member: task.member,
    })
    if (isNetworkFailure(error)) return false
    if (!error) {
      announceChange(client, 'records')
      const made = data as { patient_id?: number } | null
      return arrived(
        client,
        staffId,
        task,
        'patients',
        made?.patient_id ? String(made.patient_id) : null,
      )
    }
    // The double tap guard: the first one is in already.
    if (error.code === '23505') removeFromOutbox(staffId, task.id)
    else markFailed(staffId, task.id, 'Could not be registered. Register the family again.')
    return true
  }
  const table = task.kind === 'register' ? 'patients' : task.table
  try {
    const found = await findSaved(client, task)
    if (found) return arrived(client, staffId, task, table, found)
  } catch {
    return false
  }
  const { error } = await client.from(table).insert(task.values)
  if (isNetworkFailure(error)) return false
  if (!error) {
    // Find the new row, so its saved time can be told. If the look up
    // fails, the entry is in all the same: only the time is not told.
    let rid: string | null = null
    try {
      rid = await findSaved(client, task)
    } catch {
      rid = null
    }
    return arrived(client, staffId, task, table, rid)
  }
  // The double tap guard: the first one is in already.
  if (error.code === '23505') {
    removeFromOutbox(staffId, task.id)
    return true
  }
  markFailed(
    staffId,
    task.id,
    task.kind === 'register'
      ? 'Could not be registered. Check the details and register again.'
      : 'Could not be saved. Open the record and add it again.',
  )
  return true
}

export default function OutboxSender({
  client,
  staffId,
  medical = false,
}: {
  client: SupabaseClient
  staffId: string
  // Clinical staff also keep the records of their own room's last 7 days
  // (requests 224 and 230c).
  medical?: boolean
}) {
  const [tasks, setTasks] = useState<OutboxTask[]>([])
  const [open, setOpen] = useState(false)
  const sending = useRef(false)

  // ===== 3. Send everything waiting, in order, stopping if the network drops =====
  const sendAll = useCallback(async () => {
    if (sending.current) return
    sending.current = true
    for (const task of readOutbox(staffId)) {
      if (task.failed) continue
      if (!(await sendOne(client, staffId, task))) break
    }
    sending.current = false
  }, [client, staffId])

  useEffect(() => {
    // A task that only has its saved time left to tell is not waiting.
    const show = () => setTasks(readOutbox(staffId).filter((task) => !task.sent))
    const first = window.setTimeout(() => {
      show()
      void sendAll()
    }, 3000)
    const timer = window.setInterval(() => void sendAll(), 30_000)
    const online = () => void sendAll()
    window.addEventListener(OUTBOX_CHANGED, show)
    window.addEventListener('online', online)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(timer)
      window.removeEventListener(OUTBOX_CHANGED, show)
      window.removeEventListener('online', online)
    }
  }, [staffId, sendAll])

  // ===== 4. The device copy: soon after opening, then every 10 minutes =====
  useEffect(() => {
    const refresh = () => void refreshCopy(client, staffId, CARD_COLUMNS)
    const first = window.setTimeout(refresh, 5000)
    const timer = window.setInterval(refresh, 10 * 60_000)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(timer)
    }
  }, [client, staffId])

  // ===== 4b. Records of their own room's last 7 days, for clinical staff
  // (requests 224 and 230c) =====
  // 20 seconds after opening, then every 30 minutes; and the records opened
  // from the copy are written in the activity log when the network is back.
  useEffect(() => {
    if (!medical) return
    const refresh = () => void refreshRecordCopy(client, staffId)
    const views = () => void sendOfflineViews(client, staffId)
    const first = window.setTimeout(() => {
      views()
      refresh()
    }, 20_000)
    const timer = window.setInterval(refresh, 30 * 60_000)
    window.addEventListener('online', views)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(timer)
      window.removeEventListener('online', views)
    }
  }, [client, staffId, medical])

  if (tasks.length === 0) return null
  const failed = tasks.filter((task) => task.failed).length

  // ===== 5. The pill, and what is waiting =====
  return (
    <div className={styles.wrap}>
      {open ? (
        <div className={styles.panel}>
          <b>Waiting to send</b>
          <ul>
            {tasks.map((task) => (
              <li key={task.id}>
                <span>
                  {task.label}
                  <small>{task.failed ?? 'Sends when the network is back'}</small>
                </span>
                {task.failed ? (
                  <button onClick={() => removeFromOutbox(staffId, task.id)}>Discard</button>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <button
        className={`${styles.pill} ${failed ? styles.pillFailed : ''}`}
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        {failed
          ? `${failed === 1 ? '1 entry' : `${failed} entries`} could not be sent`
          : `${tasks.length === 1 ? '1 entry is' : `${tasks.length} entries are`} waiting for the network`}
      </button>
    </div>
  )
}
