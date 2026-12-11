/*
 * app/admin/_parts/StaffTab.tsx: every staff member, online or offline, their history, and changing one.
 *
 * Why: Anthony, 2026-10-30: "The admin can change anybody's room or access
 * and can switch a person off." Suspend keeps the account ("suspend does
 * not mean the person will have to get a new invitation"). Revoke ends it;
 * the person can be invited again and starts fresh. All three ask for the
 * admin's PIN.
 *
 * Revoked people leave this list at once (request 310, 2026-12-11: "once
 * they are revoked, they go there"): they are on Revoked staff, behind the
 * menu (app/admin/revoked), where they can be invited again. Nothing is
 * deleted.
 *
 * Shifts (request 311): an extended shift has a red outline and the tag
 * "Extended shift"; a person whose shift the admin ended shows "Shift
 * ended", and Restart (with the admin's PIN) brings them back.
 *
 * Never: offer suspend or revoke on the admin's own row. Never change a
 * person without the Save button or the PIN box.
 */
'use client'

import { useEffect, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import AccessTicks from './AccessTicks'
import PersonHistory, { seenWords } from './PersonHistory'
import SeenTag from './SeenTag'
import PinCheck from './PinCheck'
import styles from './admin.module.css'
import PersonBadge from '@/components/auth/PersonBadge'
import {
  ROLES,
  accessForRole,
  changeAccess,
  isOnline,
  loadLatestStretches,
  saveStaff,
  type Access,
  type RoomRow,
  type SessionRow,
  type StaffRow,
} from '@/lib/admin/admin'
import { roleLabel } from '@/lib/auth/roles'
import PinWindow from '@/components/shifts/PinWindow'
import {
  loadExtendedShifts,
  loadStoppedStaff,
  restartAfterShift,
  type ExtendedShift,
} from '@/lib/shifts/shifts'

type Change = 'suspend' | 'unsuspend' | 'revoke'

// ===== 1. The words for each change =====
const CHANGE_WORDS: Record<Change, { action: string; explain: string; serious: boolean }> = {
  suspend: {
    action: 'Suspend',
    explain: 'They cannot sign in until you unsuspend them. Nothing they did is lost.',
    serious: true,
  },
  unsuspend: {
    action: 'Unsuspend',
    explain: 'They can sign in again with their email.',
    serious: false,
  },
  revoke: {
    action: 'Revoke',
    explain:
      'Their access ends. To bring them back, invite them again and they start fresh with a new PIN. Nothing they did is lost.',
    serious: true,
  },
}

export function staffState(person: StaffRow): 'active' | 'suspended' | 'revoked' {
  if (person.revoked_at) return 'revoked'
  return person.is_active ? 'active' : 'suspended'
}

const STATE_TAG = {
  active: ['Active', styles.tagGreen],
  suspended: ['Suspended', styles.tagAmber],
  revoked: ['Revoked', styles.tagGrey],
} as const

// ===== 2. The list =====
// "today 10:02" as "Today 10:02", at the start of a line.
const capitalise = (words: string) => words.charAt(0).toUpperCase() + words.slice(1)

export default function StaffTab({
  client,
  myId,
  staff,
  rooms,
  reload,
}: {
  client: SupabaseClient
  myId: string
  staff: StaffRow[]
  rooms: RoomRow[]
  reload: () => Promise<void>
}) {
  const [chosenId, setChosenId] = useState<string | null>(null)
  // Who is online: the latest stretch of everybody, asked again every 15
  // seconds while this tab is open.
  const [stretches, setStretches] = useState<Record<string, SessionRow>>({})
  const [extended, setExtended] = useState<Record<string, ExtendedShift>>({})
  const [stopped, setStopped] = useState<Record<string, string>>({})
  const [restarting, setRestarting] = useState<StaffRow | null>(null)
  useEffect(() => {
    let current = true
    const ask = async () => {
      const found = await loadLatestStretches(
        client,
        staff.map((person) => person.id),
      )
      if (current) setStretches(found)
      // Shifts (request 311): extended ones get a red outline; a person the
      // admin stopped at the end of a shift gets Restart.
      const [longer, stoppedNow] = await Promise.all([
        loadExtendedShifts(client),
        loadStoppedStaff(client),
      ])
      if (!current) return
      setExtended(Object.fromEntries(longer.map((shift) => [shift.staffId, shift])))
      setStopped(stoppedNow)
    }
    void ask()
    const timer = window.setInterval(() => void ask(), 15_000)
    return () => {
      current = false
      window.clearInterval(timer)
    }
  }, [client, staff])
  const [editing, setEditing] = useState(false)
  const chosen = staff.find((person) => person.id === chosenId) ?? null
  // Everybody but the revoked (request 310): they have their own page.
  const shown = staff.filter((person) => !person.revoked_at)
  const roomName = (id: number | null) => rooms.find((room) => room.id === id)?.name ?? 'No room'

  return (
    <div className={styles.split}>
      <div className={styles.card}>
        <h3>Staff ({shown.length})</h3>
        <div className={styles.list}>
          {shown.map((person) => {
            const state = staffState(person)
            const stretch = stretches[person.id]
            const online = isOnline(stretch)
            // Active is the account; what Anthony wants to see on the list
            // is online, or when last seen (requests 299 and 300). Suspended
            // people still show; revoked ones are on Revoked staff (310).
            const [words, colour] = STATE_TAG[state]
            return (
              <button
                key={person.id}
                className={`${styles.row} ${extended[person.id] ? styles.rowExtended : ''}`}
                aria-current={person.id === chosenId}
                onClick={() => {
                  setChosenId(person.id)
                  setEditing(false)
                }}
              >
                <PersonBadge name={person.full_name} />
                <span className={styles.rowText}>
                  <b>{person.full_name}</b>
                  <small>
                    {roleLabel(person.role)}
                    {person.can_admin && person.role !== 'admin' ? ' · Admin' : ''} ·{' '}
                    {roomName(person.room_id)}
                  </small>
                  <small>
                    {online
                      ? 'Signed in now'
                      : stretch
                        ? // The badge says how long ago (request 299); this says when.
                          capitalise(seenWords(stretch.ended_at ?? stretch.last_seen_at))
                        : 'Invited, never signed in'}
                  </small>
                </span>
                {stopped[person.id] ? (
                  <span className={`${styles.tag} ${styles.tagRed}`}>Shift ended</span>
                ) : extended[person.id] ? (
                  <span className={`${styles.tag} ${styles.tagRed}`}>Extended shift</span>
                ) : state === 'active' ? (
                  <SeenTag
                    online={online}
                    seen={stretch ? (stretch.ended_at ?? stretch.last_seen_at) : null}
                  />
                ) : (
                  <span className={`${styles.tag} ${colour}`}>{words}</span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {chosen ? (
        <div>
          {stopped[chosen.id] ? (
            <div className={styles.card}>
              <h3>Shift ended by an admin</h3>
              <p className={styles.muted}>
                {chosen.full_name} cannot sign in until you restart them.
              </p>
              <div className={styles.buttons}>
                <button
                  type="button"
                  className={`${styles.button} ${styles.primary}`}
                  onClick={() => setRestarting(chosen)}
                >
                  Restart
                </button>
              </div>
            </div>
          ) : null}
          <HistoryScroll key={`h-${chosen.id}`}>
            <PersonHistory
              client={client}
              person={chosen}
              roomName={roomName(chosen.room_id)}
              stretch={stretches[chosen.id]}
              editing={editing}
              onEdit={() => setEditing(!editing)}
            />
          </HistoryScroll>
          {editing ? (
            <PersonEditor
              // A new key per person starts the form fresh.
              key={chosen.id}
              client={client}
              person={chosen}
              isMe={chosen.id === myId}
              rooms={rooms}
              reload={reload}
            />
          ) : null}
        </div>
      ) : (
        <div className={styles.card}>
          <p className={styles.muted}>Tap a name to see what they did.</p>
        </div>
      )}

      {restarting ? (
        <PinWindow
          title={`Restart ${restarting.full_name}?`}
          why={`${restarting.full_name} can sign in again and start a new shift. Type your PIN to confirm.`}
          action="Restart"
          danger={false}
          run={(pin) => restartAfterShift(client, restarting.id, pin)}
          onDone={() => {
            setStopped((now) => {
              const left = { ...now }
              delete left[restarting.id]
              return left
            })
            setRestarting(null)
            void reload()
          }}
          onCancel={() => setRestarting(null)}
        />
      ) : null}
    </div>
  )
}

// On a phone the history sits under the list, so bring it into view.
function HistoryScroll({ children }: { children: React.ReactNode }) {
  const box = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (window.innerWidth >= 900) return
    // A moment later, so the card is on the screen before it is scrolled to.
    const timer = window.setTimeout(
      () => box.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
      150,
    )
    return () => window.clearTimeout(timer)
  }, [])
  return <div ref={box}>{children}</div>
}

// ===== 3. One person: role, room, access, and the PIN changes =====
function PersonEditor({
  client,
  person,
  isMe,
  rooms,
  reload,
}: {
  client: SupabaseClient
  person: StaffRow
  isMe: boolean
  rooms: RoomRow[]
  reload: () => Promise<void>
}) {
  const [role, setRole] = useState(person.role)
  const [roomId, setRoomId] = useState<number | null>(person.room_id)
  const [access, setAccess] = useState<Access>({
    can_patients: person.can_patients,
    can_medical: person.can_medical,
    can_pharmacy: person.can_pharmacy,
    can_lab: person.can_lab,
    can_announce: person.can_announce,
    can_admin: person.can_admin,
  })
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ good: boolean; text: string } | null>(null)
  const [asking, setAsking] = useState<Change | null>(null)
  const state = staffState(person)

  // On a phone the editor sits under the list, so bring it into view.
  const card = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (window.innerWidth < 900)
      card.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [])

  // A new role brings that role's starting access, as on the invite form.
  function pickRole(next: string) {
    setRole(next)
    setAccess(accessForRole(next))
  }

  async function save() {
    if (roomId === null) {
      setMessage({ good: false, text: 'Choose a room first. Messages go from room to room.' })
      return
    }
    setBusy(true)
    setMessage(null)
    const problem = await saveStaff(client, person.id, { role, room_id: roomId, ...access })
    if (!problem) await reload()
    setBusy(false)
    setMessage(problem ? { good: false, text: problem } : { good: true, text: 'Saved.' })
  }

  return (
    <div className={styles.card} ref={card}>
      <div className={styles.sectionHead}>
        <PersonBadge name={person.full_name} />
        <div>
          <b>{person.full_name}</b>
          <small>{person.email}</small>
        </div>
      </div>

      {state === 'revoked' ? (
        <p className={styles.muted}>
          Revoked. They are now on Revoked staff, in the menu, where you can invite them again.
        </p>
      ) : (
        <>
          <div className={styles.fields}>
            <div className={styles.field}>
              <label htmlFor="edit-role">Role</label>
              <select
                id="edit-role"
                className={styles.input}
                value={role}
                onChange={(event) => pickRole(event.target.value)}
              >
                {ROLES.map(([value, words]) => (
                  <option key={value} value={value}>
                    {words}
                  </option>
                ))}
              </select>
            </div>
            <div className={styles.field}>
              <label htmlFor="edit-room">Room</label>
              <select
                id="edit-room"
                className={styles.input}
                value={roomId ?? ''}
                onChange={(event) =>
                  setRoomId(event.target.value ? Number(event.target.value) : null)
                }
              >
                {/* Everybody has a room (2026-11-09, option A). Somebody
                    without one yet is asked to choose. */}
                <option value="" disabled>
                  Choose a room
                </option>
                {rooms
                  .filter((room) => room.is_active)
                  .map((room) => (
                    <option key={room.id} value={room.id}>
                      {room.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>
          <AccessTicks value={access} onChange={setAccess} open />
          {message ? (
            <p className={message.good ? styles.good : styles.error}>{message.text}</p>
          ) : null}
          <div className={styles.buttons}>
            <button className={`${styles.button} ${styles.primary}`} onClick={save} disabled={busy}>
              {busy ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </>
      )}

      {/* ----- Suspend, unsuspend, revoke: never on your own account ----- */}
      {isMe ? (
        <p className={styles.muted}>This is you. Another admin can suspend or revoke you.</p>
      ) : (
        <div className={styles.buttons}>
          {state === 'active' ? (
            <button
              className={`${styles.button} ${styles.danger}`}
              onClick={() => setAsking('suspend')}
            >
              Suspend
            </button>
          ) : null}
          {state === 'suspended' ? (
            <button className={styles.button} onClick={() => setAsking('unsuspend')}>
              Unsuspend
            </button>
          ) : null}
          {state !== 'revoked' ? (
            <button
              className={`${styles.button} ${styles.danger}`}
              onClick={() => setAsking('revoke')}
            >
              Revoke
            </button>
          ) : null}
        </div>
      )}

      {asking ? (
        <PinCheck
          title={`${CHANGE_WORDS[asking].action} ${person.full_name}?`}
          explain={CHANGE_WORDS[asking].explain}
          action={CHANGE_WORDS[asking].action}
          serious={CHANGE_WORDS[asking].serious}
          run={(pin) => changeAccess(client, person.id, asking, pin)}
          onDone={async () => {
            setAsking(null)
            await reload()
          }}
          onCancel={() => setAsking(null)}
        />
      ) : null}
    </div>
  )
}
