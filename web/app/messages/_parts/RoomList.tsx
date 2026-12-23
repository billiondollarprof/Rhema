/*
 * The rooms and groups, on the left of Messages.
 *
 * Why: lifted out of a page that had grown past 500 lines (request 363, 2026-12-23).
 *      It draws and tells the page; the page keeps the data and the saving.
 * Never: read or save anything by itself.
 */
'use client'

import type { useRouter } from 'next/navigation'
import type { StaffMember } from '@/lib/auth/session'
import Link from 'next/link'
import styles from '../messages.module.css'
import { type Message, type Target } from '@/lib/messages/messages'

export function RoomList({
  staff,
  conversations,
  chosen,
  router,
}: {
  staff: StaffMember
  conversations: { last: Message; unread: number; key: string; name: string; target: Target }[]
  chosen: string | null
  router: ReturnType<typeof useRouter>
}) {
  return (
    <section className={styles.list} aria-label="Rooms">
      <h2>Messages</h2>
      <p className={styles.muted}>From {staff.room?.name ?? 'your room'}</p>
      {/* Announcements moved here from Home, so Home keeps four buttons
              (Anthony, 2026-11-16). For those who may announce. */}
      {staff.can_announce ? (
        <Link className={styles.announce} href="/announce/">
          Announce to everybody
        </Link>
      ) : null}
      {conversations.map((conversation) => (
        <button
          key={conversation.key}
          className={styles.row}
          aria-current={conversation.key === chosen ? 'true' : undefined}
          onClick={() => router.replace(`/messages/?c=${conversation.key}`, { scroll: false })}
        >
          <span>
            <b>{conversation.name}</b>
            <small>{conversation.last ? conversation.last.body : 'No messages yet'}</small>
          </span>
          {conversation.unread ? <em className={styles.unread}>{conversation.unread}</em> : null}
        </button>
      ))}
    </section>
  )
}
