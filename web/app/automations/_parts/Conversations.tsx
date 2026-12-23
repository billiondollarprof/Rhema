/*
 * automations/_parts/Conversations.tsx: the Messages place. What patients
 * sent to the hospital's WhatsApp number (and by SMS), their quick replies,
 * and the admin's answers.
 *
 * Why: Anthony, 2026-12-14 (request 317): "when somebody sends a message on
 * WhatsApp, they'll read it inside the app. So we'll section that place as
 * a messaging place, make it easy. It looks nice... the admin can respond."
 *
 * How: a list of the phones that wrote, newest first, with the names on
 * that phone and how many are unread. Open one: the whole conversation,
 * and (within WhatsApp's 24 hours) an answer: pick a ready answer or write
 * one. Opening a conversation marks it read and is logged by the database.
 * The list looks again every minute while the page is open.
 *
 * Never: show this to anybody but the admin (the database refuses anyway);
 * send an answer twice (the database stops a double tap).
 */
'use client'

import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { HOSPITAL_TIME_ZONE } from '@/lib/time/zone'
import {
  BUTTON_WORDS,
  loadConversations,
  loadLines,
  sendAnswer,
  type Conversation,
  type Line,
} from '@/lib/automations/automations'
import styles from '../automations.module.css'

// Ready answers: one tap puts the words in the box, to send or change.
const READY = [
  'Thank you. We have received your message.',
  'Please call the hospital.',
  'Please come to the hospital.',
  'Your appointment is confirmed.',
  'We will call you shortly.',
]

// A phone the way staff read it: +2348031234567 shows as 08031234567.
function phoneWords(phone: string): string {
  return phone.startsWith('+234') ? `0${phone.slice(4)}` : phone
}

function timeWords(iso: string): string {
  const when = new Date(iso)
  const sameDay =
    when.toLocaleDateString('en-GB', { timeZone: HOSPITAL_TIME_ZONE }) ===
    new Date().toLocaleDateString('en-GB', { timeZone: HOSPITAL_TIME_ZONE })
  return sameDay
    ? when.toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: HOSPITAL_TIME_ZONE,
      })
    : when.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        timeZone: HOSPITAL_TIME_ZONE,
      })
}

const lastWords = (c: Conversation) =>
  c.last_button ? (BUTTON_WORDS[c.last_button] ?? c.last_button) : (c.last_words ?? '')

// ===== 1. The Messages place =====
export default function Conversations({ client }: { client: SupabaseClient }) {
  const [list, setList] = useState<Conversation[] | null>(null)
  const [open, setOpen] = useState<Conversation | null>(null)

  const reload = useCallback(async () => {
    const found = await loadConversations(client)
    if (found) setList(found)
  }, [client])

  useEffect(() => {
    const first = window.setTimeout(() => void reload(), 0)
    const every = window.setInterval(() => void reload(), 60000)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(every)
    }
  }, [reload])

  return (
    <section className={styles.group} aria-label="Messages from patients">
      <h3>Messages from patients</h3>
      <div className={`${styles.inbox} ${open ? styles.inboxOpen : ''}`}>
        {/* ===== 2. The list ===== */}
        <div className={styles.inboxList}>
          {list === null ? (
            <p className={styles.muted}>Loading…</p>
          ) : list.length === 0 ? (
            <p className={styles.muted}>
              No messages yet. When a patient writes to the hospital&apos;s WhatsApp number, or taps
              👍 or 👎, it shows here.
            </p>
          ) : (
            list.map((c) => (
              <button
                key={c.phone}
                type="button"
                className={styles.inboxRow}
                aria-current={open?.phone === c.phone}
                onClick={() => setOpen(c)}
              >
                <span className={styles.inboxWho}>
                  <b>{c.names || phoneWords(c.phone)}</b>
                  <span className={styles.muted}>{timeWords(c.last_at)}</span>
                </span>
                <span className={styles.inboxLast}>
                  {c.last_direction === 'out' ? 'You: ' : ''}
                  {lastWords(c)}
                </span>
                <span className={styles.inboxTags}>
                  {c.unread > 0 ? <span className={styles.unread}>{c.unread} new</span> : null}
                  {c.stopped ? <span className={styles.off}>Stopped</span> : null}
                </span>
              </button>
            ))
          )}
        </div>

        {/* ===== 3. One conversation ===== */}
        {open ? (
          <Thread
            key={open.phone}
            client={client}
            conversation={open}
            onBack={() => setOpen(null)}
            onChanged={() => void reload()}
          />
        ) : (
          <div className={styles.inboxEmpty}>
            <p className={styles.muted}>Choose a conversation to read it.</p>
          </div>
        )}
      </div>
    </section>
  )
}

// ===== 4. The conversation and the answer =====
function Thread({
  client,
  conversation,
  onBack,
  onChanged,
}: {
  client: SupabaseClient
  conversation: Conversation
  onBack: () => void
  onChanged: () => void
}) {
  const [lines, setLines] = useState<Line[] | null>(null)
  const [words, setWords] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const reload = useCallback(async () => {
    const found = await loadLines(client, conversation.phone)
    if (found) setLines(found)
    onChanged()
  }, [client, conversation.phone, onChanged])

  useEffect(() => {
    const first = window.setTimeout(() => void reload(), 0)
    return () => window.clearTimeout(first)
  }, [reload])

  async function send() {
    if (!words.trim()) {
      setProblem('Write the answer first.')
      return
    }
    setBusy(true)
    setProblem(null)
    const failed = await sendAnswer(client, conversation.phone, words.trim())
    setBusy(false)
    if (failed) setProblem(failed)
    else setWords('')
    await reload()
  }

  return (
    <div className={styles.thread}>
      <div className={styles.threadHead}>
        <button type="button" className={`${styles.button} ${styles.back}`} onClick={onBack}>
          Back
        </button>
        <div>
          <b>{conversation.names || 'Not on any file'}</b>
          <p className={styles.muted}>{phoneWords(conversation.phone)}</p>
        </div>
      </div>

      <ol className={styles.lines}>
        {(lines ?? []).map((line) => (
          <li key={line.id} className={line.direction === 'in' ? styles.lineIn : styles.lineOut}>
            <span className={styles.bubble}>
              {line.button ? <b>{BUTTON_WORDS[line.button] ?? line.button}</b> : line.body}
            </span>
            <span className={styles.lineMeta}>
              {timeWords(line.created_at)}
              {line.direction === 'in' && line.channel === 'sms' ? ' · SMS' : ''}
              {line.direction === 'out' ? ` · ${line.sent_by_name ?? 'Sent by the system'}` : ''}
              {line.direction === 'out' && line.status === 'failed' ? ' · did not go' : ''}
              {line.direction === 'out' && line.status === 'read' ? ' · read' : ''}
            </span>
          </li>
        ))}
      </ol>

      {conversation.stopped ? (
        <p className={styles.muted}>This patient stopped messages, so no answer can be sent.</p>
      ) : conversation.can_answer ? (
        <div className={styles.answer}>
          <div className={styles.pick} role="group" aria-label="Ready answers">
            {READY.map((ready) => (
              <button
                key={ready}
                type="button"
                className={styles.chip}
                aria-pressed={words === ready}
                onClick={() => setWords(ready)}
              >
                {ready}
              </button>
            ))}
          </div>
          <label htmlFor="answer-words" className={styles.muted}>
            Or write your own answer
          </label>
          <textarea
            id="answer-words"
            className={styles.input}
            maxLength={1000}
            rows={3}
            value={words}
            onChange={(event) => setWords(event.target.value)}
          />
          {problem ? <p className={styles.error}>{problem}</p> : null}
          <div className={styles.actions}>
            <button
              type="button"
              className={`${styles.button} ${styles.primary}`}
              disabled={busy}
              onClick={() => void send()}
            >
              {busy ? 'Sending…' : 'Send on WhatsApp'}
            </button>
          </div>
        </div>
      ) : (
        <p className={styles.muted}>
          WhatsApp allows an answer only within 24 hours of the patient&apos;s last message. Please
          call the patient on {phoneWords(conversation.phone)}.
        </p>
      )}
    </div>
  )
}
