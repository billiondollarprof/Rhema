/*
 * The messages of one conversation.
 *
 * Why: lifted out of a page that had grown past 500 lines (request 363, 2026-12-23).
 *      It draws and tells the page; the page keeps the data and the saving.
 * Never: read or save anything by itself.
 */
'use client'

import type { StaffMember } from '@/lib/auth/session'
import styles from '../messages.module.css'
import { GROUP_WORDS, canStillEdit, type Message } from '@/lib/messages/messages'
import { time, TickMark } from './small'
import type { Dispatch, SetStateAction, RefObject } from 'react'

export function Bubbles({
  thread,
  shownWaiting,
  shownSending,
  myRoom,
  messages,
  staff,
  picked,
  editing,
  setEditing,
  savingEdit,
  saveEdit,
  setPicked,
  ticks,
  setReplyTo,
  bottom,
}: {
  thread: Message[]
  shownWaiting: { key: string; body: string; target: string }[]
  shownSending: { key: string; body: string; target: string }[]
  myRoom: number
  messages: Message[] | null
  staff: StaffMember
  picked: number | null
  editing: { id: number; body: string } | null
  setEditing: Dispatch<SetStateAction<{ id: number; body: string } | null>>
  savingEdit: boolean
  saveEdit: () => Promise<void>
  setPicked: Dispatch<SetStateAction<number | null>>
  ticks: (message: Message) => 2 | 1
  setReplyTo: Dispatch<SetStateAction<Message | null>>
  bottom: RefObject<HTMLDivElement | null>
}) {
  return (
    <div className={styles.bubbles}>
      {thread.length === 0 && shownWaiting.length === 0 && shownSending.length === 0 ? (
        <p className={styles.muted}>No messages yet. Write the first one below.</p>
      ) : null}
      {thread.map((message) => {
        const mine = message.from_room_id === myRoom
        const answered = message.reply_to
          ? (messages ?? []).find((one) => one.id === message.reply_to)
          : null
        const forMe = message.mention_staff === staff.id
        const isPicked = picked === message.id
        if (editing?.id === message.id) {
          return (
            <div key={message.id} className={`${styles.bubble} ${styles.mine}`}>
              <textarea
                className={styles.editBox}
                aria-label="Change your message"
                maxLength={2000}
                rows={3}
                value={editing.body}
                onChange={(event) => setEditing({ id: message.id, body: event.target.value })}
              />
              <div className={styles.bubbleActions}>
                <button
                  className={styles.action}
                  disabled={savingEdit || !editing.body.trim()}
                  onClick={saveEdit}
                >
                  {savingEdit ? 'Saving…' : 'Save'}
                </button>
                <button
                  className={styles.action}
                  disabled={savingEdit}
                  onClick={() => setEditing(null)}
                >
                  Cancel
                </button>
              </div>
            </div>
          )
        }
        return (
          <div
            key={message.id}
            className={`${styles.bubble} ${mine ? styles.mine : ''} ${forMe ? styles.forMe : ''}`}
          >
            {/* Tap or hold the message for Reply and Edit. */}
            <button
              type="button"
              className={styles.bubbleTap}
              aria-expanded={isPicked}
              aria-label={`Message from ${message.sender?.full_name ?? 'Staff'}`}
              onClick={() => setPicked(isPicked ? null : message.id)}
              onContextMenu={(event) => {
                event.preventDefault()
                setPicked(message.id)
              }}
            >
              {answered ? (
                <span className={styles.quote}>
                  {answered.sender?.full_name ?? 'Staff'}: {answered.body}
                </span>
              ) : null}
              {message.mention ? (
                <span className={styles.tag}>
                  {forMe ? 'For you' : `@${message.mention.full_name}`}
                </span>
              ) : null}
              <p>{message.body}</p>
              <small>
                {message.sender?.full_name ?? 'Staff'}
                {!mine && !message.to_room_id && message.to_kind
                  ? ` · to ${GROUP_WORDS[message.to_kind]}`
                  : ''}{' '}
                · {time(message.created_at)}
                {message.edited_at ? ' · edited' : ''}
                {mine ? (
                  <span
                    className={ticks(message) === 2 ? styles.read : styles.sent}
                    aria-label={ticks(message) === 2 ? 'Read' : 'Sent'}
                  >
                    <TickMark double={ticks(message) === 2} />
                  </span>
                ) : null}
              </small>
            </button>
            {isPicked ? (
              <div className={styles.bubbleActions}>
                <button
                  className={styles.action}
                  onClick={() => {
                    setReplyTo(message)
                    setPicked(null)
                  }}
                >
                  Reply
                </button>
                {canStillEdit(message, staff.id) ? (
                  <button
                    className={styles.action}
                    onClick={() => setEditing({ id: message.id, body: message.body })}
                  >
                    Edit
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        )
      })}
      {shownSending.map((item) => (
        <div key={item.key} className={`${styles.bubble} ${styles.mine} ${styles.pending}`}>
          <p>{item.body}</p>
          <small>
            Sending <span aria-label="Sending">🕓</span>
          </small>
        </div>
      ))}
      {shownWaiting.map((item) => (
        <div key={item.key} className={`${styles.bubble} ${styles.mine} ${styles.pending}`}>
          <p>{item.body}</p>
          <small>
            Waiting for the network <span aria-label="Waiting">🕓</span>
          </small>
        </div>
      ))}
      <div ref={bottom} />
    </div>
  )
}
