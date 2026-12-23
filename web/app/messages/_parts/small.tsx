/*
 * The small pieces of Messages: which conversation, the time, the ticks.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: call the database.
 */
'use client'

import { HOSPITAL_TIME_ZONE } from '@/lib/time/zone'
import styles from '../messages.module.css'
import { type Message } from '@/lib/messages/messages'

// ===== 1. Which conversation a message belongs to, for this room =====
// "room:12" is the conversation with room 12; "kind:nursing" is a group.
export function conversationOf(message: Message, myRoom: number): string {
  if (message.to_everyone) return 'general'
  if (message.from_room_id === myRoom) {
    return message.to_room_id ? `room:${message.to_room_id}` : `kind:${message.to_kind}`
  }
  return `room:${message.from_room_id}`
}

export const time = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', {
    timeZone: HOSPITAL_TIME_ZONE,
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })

// ===== Ticks, drawn like WhatsApp's =====
// Anthony, 2026-11-09: the second tick sits over the first, "stacked...
// just like on WhatsApp", not two ticks side by side. The second tick
// starts inside the first, so its short arm hides behind it.
export function TickMark({ double }: { double: boolean }) {
  return (
    <svg
      className={styles.tickMark}
      width={double ? 17 : 12}
      height="11"
      viewBox={double ? '0 0 17 11' : '0 0 12 11'}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M1.2 6.2 4.4 9.4 10.8 1.6" />
      {double ? <path d="M7.4 8.3 8.6 9.4 15 1.6" /> : null}
    </svg>
  )
}
