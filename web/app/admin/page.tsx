/*
 * app/admin/page.tsx: Admin. Staff, invitations, rooms, prices, the
 * activity log, Data (download our data) and Vaccines, in seven tabs (Prices added
 * 2026-11-16, Settings part 1; Data added 2026-11-16, request 217a; Vaccines
 * added 2026-12-15, request 324).
 *
 * Why: build step 7 and request 112 (Anthony, 2026-10-30). "Super simple
 * system to use... easy flow." So one page, a few tabs, and the tab is kept
 * in the address (?tab=invite), so a refresh or the Home button "Invite
 * staff" opens the right one.
 *
 * Only a person with admin access sees this page. The database checks it
 * again on every read and change, so the page hiding itself is only a
 * courtesy.
 *
 * Never: show anything here to somebody without admin access.
 */
'use client'

import { Suspense, useCallback, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import ActivityTab from './_parts/ActivityTab'
import DataTab from './_parts/DataTab'
import InviteTab from './_parts/InviteTab'
import PricesTab from './_parts/PricesTab'
import RoomsTab from './_parts/RoomsTab'
import StaffTab from './_parts/StaffTab'
import SettingsTab from './_parts/SettingsTab'
import VaccinesTab from './_parts/VaccinesTab'
import { useFeature } from '@/lib/features/features'
import styles from './_parts/admin.module.css'
import AppShell from '@/components/shell/AppShell'
import {
  listInvites,
  listRooms,
  listStaff,
  type InviteRow,
  type RoomRow,
  type StaffRow,
} from '@/lib/admin/admin'
import { onChange } from '@/lib/live/changes'
import { useRightPage } from '@/lib/auth/routes'
import { useAuth } from '@/lib/auth/session'

// ===== 1. The tabs =====
const TABS = [
  ['staff', 'Staff'],
  ['invite', 'Invite'],
  ['rooms', 'Rooms'],
  // Settings part 1 (2026-11-16): the price list.
  ['prices', 'Prices'],
  // Request 324 (2026-12-15): the vaccine list for each visit. Shown only
  // while Immunisation is on (request 354).
  ['vaccines', 'Vaccines'],
  ['activity', 'Activity'],
  // Request 217a (2026-11-16): download everything, admin and PIN only.
  ['data', 'Data'],
  // Request 354 (2026-12-21): the hospital's switches.
  ['settings', 'Settings'],
] as const
type Tab = (typeof TABS)[number][0]

function Admin() {
  const auth = useAuth()
  useRightPage(auth.status, '/admin/')
  const router = useRouter()
  const params = useSearchParams()
  const asked = params.get('tab')
  const tab: Tab = TABS.some(([key]) => key === asked) ? (asked as Tab) : 'staff'
  const { client, staff: me } = auth

  const immunisation = useFeature(client, 'immunisation')
  const [staff, setStaff] = useState<StaffRow[] | null>(null)
  const [invites, setInvites] = useState<InviteRow[]>([])
  const [rooms, setRooms] = useState<RoomRow[]>([])

  // ===== 2. Load everything once, and again after each change =====
  const reload = useCallback(async () => {
    if (!client) return
    const [people, open, places] = await Promise.all([
      listStaff(client),
      listInvites(client),
      listRooms(client),
    ])
    setStaff(people)
    setInvites(open)
    setRooms(places)
  }, [client])

  useEffect(() => {
    if (auth.status !== 'ready' || !me?.can_admin) return
    const timer = window.setTimeout(reload, 0)
    // The Refresh button, and anybody's change (an invitation, an access
    // change), read the lists again without leaving the page.
    const stop = client ? onChange(client, 'records', () => void reload()) : undefined
    return () => {
      window.clearTimeout(timer)
      stop?.()
    }
  }, [auth.status, me?.can_admin, reload, client])

  if (auth.status !== 'ready' || !client || !me) return null

  // ===== 3. The page =====
  return (
    <AppShell>
      <div className={styles.page}>
        <h2>Admin</h2>
        {!me.can_admin ? (
          <p className={styles.muted}>Only an admin can open this page.</p>
        ) : (
          <>
            <div className={styles.tabs} role="tablist">
              {TABS.filter(([key]) => key !== 'vaccines' || immunisation.on === true).map(
                ([key, words]) => (
                  <button
                    key={key}
                    role="tab"
                    aria-selected={tab === key}
                    onClick={() => router.replace(`/admin/?tab=${key}`)}
                  >
                    {words}
                  </button>
                ),
              )}
            </div>

            {staff === null ? <p className={styles.muted}>Loading…</p> : null}
            {staff && tab === 'staff' ? (
              <StaffTab client={client} myId={me.id} staff={staff} rooms={rooms} reload={reload} />
            ) : null}
            {staff && tab === 'invite' ? (
              <InviteTab
                client={client}
                invites={invites}
                rooms={rooms}
                staff={staff}
                reload={reload}
              />
            ) : null}
            {staff && tab === 'rooms' ? (
              <RoomsTab client={client} rooms={rooms} reload={reload} />
            ) : null}
            {staff && tab === 'prices' ? <PricesTab client={client} /> : null}
            {staff && tab === 'vaccines' && immunisation.on ? (
              <VaccinesTab client={client} />
            ) : null}
            {staff && tab === 'activity' ? <ActivityTab client={client} staff={staff} /> : null}
            {staff && tab === 'data' ? <DataTab client={client} /> : null}
            {staff && tab === 'settings' ? (
              <SettingsTab client={client} onChanged={() => void immunisation.change()} />
            ) : null}
          </>
        )}
      </div>
    </AppShell>
  )
}

// The address is read in the browser, so the page waits for it.
export default function AdminPage() {
  return (
    <Suspense fallback={null}>
      <Admin />
    </Suspense>
  )
}
