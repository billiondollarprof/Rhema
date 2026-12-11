/*
 * app/admin/revoked/page.tsx: Revoked staff, behind the menu, for admins.
 *
 * Why: Anthony, 2026-12-11 (request 310): "once they are revoked, they go
 * there... not under the admin... behind the hamburger menu... revoked
 * staffs... if I want to re-invite someone I have revoked, I'll just go
 * there and invite the person again." Nothing is deleted: each person shows
 * with the day they were revoked and their last role and room.
 *
 * Invite again opens the Invite form with the name, email, old role and
 * old room filled in; Send there reminds that they were revoked before.
 *
 * Never: show this to anybody but an admin (the database only gives the
 * staff list to admins too), or delete anybody from here.
 */
'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import AppShell from '@/components/shell/AppShell'
import PersonBadge from '@/components/auth/PersonBadge'
import styles from '../_parts/admin.module.css'
import { listRooms, listStaff, type RoomRow, type StaffRow } from '@/lib/admin/admin'
import { roleLabel } from '@/lib/auth/roles'
import { useRightPage } from '@/lib/auth/routes'
import { useAuth } from '@/lib/auth/session'

// "3 December 2026"
const day = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

export default function RevokedStaffPage() {
  const auth = useAuth()
  useRightPage(auth.status, '/admin/revoked/')
  const { client, staff: me } = auth

  // ===== 1. The revoked people, newest first, and the rooms' names =====
  const [people, setPeople] = useState<StaffRow[] | null>(null)
  const [rooms, setRooms] = useState<RoomRow[]>([])
  useEffect(() => {
    if (!client || !me?.can_admin) return
    let current = true
    void Promise.all([listStaff(client), listRooms(client)]).then(([everybody, found]) => {
      if (!current) return
      setRooms(found)
      setPeople(
        everybody
          .filter((person) => person.revoked_at)
          .sort((a, b) => (b.revoked_at as string).localeCompare(a.revoked_at as string)),
      )
    })
    return () => {
      current = false
    }
  }, [client, me?.can_admin])

  if (auth.status !== 'ready' || !client || !me) return null
  const roomName = (id: number | null) => rooms.find((room) => room.id === id)?.name ?? 'No room'

  // ===== 2. The page =====
  return (
    <AppShell>
      <div className={styles.page}>
        <h2>Revoked staff</h2>
        {!me.can_admin ? (
          <p className={styles.muted}>Only an admin can open this page.</p>
        ) : people === null ? (
          <p className={styles.muted}>Loading…</p>
        ) : people.length === 0 ? (
          <p className={styles.muted}>Nobody has been revoked.</p>
        ) : (
          <div className={styles.card}>
            <p className={styles.muted}>
              They cannot sign in. Nothing they did is lost. Invite again to bring one back.
            </p>
            <div className={styles.list}>
              {people.map((person) => (
                <div key={person.id} className={styles.row}>
                  <PersonBadge name={person.full_name} />
                  <span className={styles.rowText}>
                    <b>{person.full_name}</b>
                    <small>
                      {roleLabel(person.role)} · {roomName(person.room_id)}
                    </small>
                    <small>
                      {person.email} · revoked {day(person.revoked_at as string)}
                    </small>
                  </span>
                  <Link
                    className={styles.button}
                    href={`/admin/?tab=invite&${new URLSearchParams({
                      name: person.full_name,
                      email: person.email,
                      role: person.role,
                      room: String(person.room_id ?? ''),
                    }).toString()}`}
                  >
                    Invite again
                  </Link>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  )
}
