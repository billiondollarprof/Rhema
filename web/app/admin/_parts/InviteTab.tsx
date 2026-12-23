/*
 * app/admin/_parts/InviteTab.tsx: invite a new staff member, and the
 * invitations still open.
 *
 * Why: the demo's "Invite staff" form, and Anthony, 2026-10-30: the
 * invitation is a link that opens sign in with the email already typed in,
 * but "if they do not click the link, they can still type in the email".
 * It lasts 72 hours; "the admin will see that this invitation has expired"
 * and can send it again. Cancelling asks for the admin's PIN.
 *
 * Saving the invitation also emails it (2026-11-07, through the Worker and
 * Resend). Each invitation keeps a "Copy link" button too, for when the
 * email does not arrive and the link goes another way, such as WhatsApp.
 *
 * Never: show an invitation as waiting once it has run out.
 */
'use client'

import { useState } from 'react'
import { useSearchParams } from 'next/navigation'
import FloatingWindow from '@/components/confirm/FloatingWindow'
import windowStyles from '@/components/confirm/FloatingWindow.module.css'
import type { SupabaseClient } from '@supabase/supabase-js'
import AccessTicks from './AccessTicks'
import PinCheck from './PinCheck'
import styles from './admin.module.css'
import activityStyles from './activity.module.css'
import Icon from '@/components/shell/Icon'
import {
  ROLES,
  accessForRole,
  cancelInvite,
  emailInvite,
  inviteLink,
  inviteStaff,
  inviteState,
  sendInviteAgain,
  timeLeftWords,
  type Access,
  type InviteRow,
  type RoomRow,
  type StaffRow,
} from '@/lib/admin/admin'
import { roleLabel } from '@/lib/auth/roles'

// ===== 1. The tab: the form, then the open invitations =====
export default function InviteTab({
  client,
  invites,
  rooms,
  staff,
  reload,
}: {
  client: SupabaseClient
  invites: InviteRow[]
  rooms: RoomRow[]
  // Everybody, revoked too: inviting a revoked email reminds (request 310).
  staff: StaffRow[]
  reload: () => Promise<void>
}) {
  return (
    <div className={styles.split}>
      <InviteForm client={client} rooms={rooms} staff={staff} reload={reload} />
      <Invitations client={client} invites={invites} reload={reload} />
    </div>
  )
}

// ===== 2. The form =====
function InviteForm({
  client,
  rooms,
  staff,
  reload,
}: {
  client: SupabaseClient
  rooms: RoomRow[]
  staff: StaffRow[]
  reload: () => Promise<void>
}) {
  // From Revoked staff's "Invite again" (request 310): the person's name,
  // email, old role and old room, filled in.
  const params = useSearchParams()
  const givenRole = params.get('role') ?? 'front_desk'
  const [name, setName] = useState(params.get('name') ?? '')
  const [email, setEmail] = useState(params.get('email') ?? '')
  const [role, setRole] = useState(givenRole)
  const [roomId, setRoomId] = useState<number | null>(Number(params.get('room')) || null)
  const [access, setAccess] = useState<Access>(accessForRole(givenRole))
  // Inviting an email that was revoked before: the floating window (310).
  const [revokedBefore, setRevokedBefore] = useState<StaffRow | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState<string | null>(null)

  const cleanEmail = email.trim().toLowerCase()
  const ready =
    name.trim().length >= 2 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanEmail) && roomId !== null

  const roomName = (id: number | null) => rooms.find((room) => room.id === id)?.name ?? 'no room'

  // Send: an email revoked before asks first (request 310: "the system will
  // remind you... this person has been revoked before... the previous time
  // the person was invited as... [role and] room").
  function trySend() {
    const before = staff.find(
      (person) => person.revoked_at && person.email.trim().toLowerCase() === cleanEmail,
    )
    if (before) setRevokedBefore(before)
    else void send()
  }

  async function send(choice?: { role: string; roomId: number | null }) {
    setRevokedBefore(null)
    setBusy(true)
    setError(null)
    // Kept the old role and room: their starting access too.
    const useRole = choice?.role ?? role
    const useRoom = choice ? choice.roomId : roomId
    const useAccess = choice ? accessForRole(choice.role) : access
    const problem = await inviteStaff(client, {
      email: cleanEmail,
      full_name: name.trim(),
      role: useRole,
      room_id: useRoom,
      ...useAccess,
    })
    if (problem) {
      setBusy(false)
      setError(problem)
      return
    }
    // Saved. Now email it; if the email fails, the link can still be copied.
    const emailProblem = await emailInvite(client, cleanEmail)
    setBusy(false)
    if (emailProblem) setError(emailProblem)
    else setSent(cleanEmail)
    setName('')
    setEmail('')
    await reload()
  }

  return (
    <div className={styles.card}>
      <div className={styles.sectionHead}>
        <i>
          <Icon name="reg" size={20} />
        </i>
        <div>
          <b>Invite a new staff member</b>
          <small>They sign in with a code sent to this email</small>
        </div>
      </div>

      <div className={styles.fields}>
        <div className={styles.field}>
          <label htmlFor="invite-name">Full name</label>
          <input
            id="invite-name"
            className={styles.input}
            placeholder="e.g. Chioma Eze"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div className={styles.field}>
          <label htmlFor="invite-email">Email</label>
          <input
            id="invite-email"
            className={styles.input}
            type="email"
            inputMode="email"
            placeholder="name@example.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>
        <div className={styles.field}>
          <label htmlFor="invite-role">Role</label>
          <select
            id="invite-role"
            className={styles.input}
            value={role}
            onChange={(event) => {
              setRole(event.target.value)
              setAccess(accessForRole(event.target.value))
              // An admin goes to an Admin Office, if there is one.
              const office = rooms.find((room) => room.kind === 'office' && room.is_active)
              if (event.target.value === 'admin' && office) setRoomId(office.id)
            }}
          >
            {ROLES.map(([value, words]) => (
              <option key={value} value={value}>
                {words}
              </option>
            ))}
          </select>
        </div>
        <div className={styles.field}>
          <label htmlFor="invite-room">Room</label>
          <select
            id="invite-room"
            className={styles.input}
            value={roomId ?? ''}
            onChange={(event) => setRoomId(event.target.value ? Number(event.target.value) : null)}
          >
            {/* Everybody has a room, admins included (Anthony, 2026-11-09,
                option A): messages go from room to room. */}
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

      <AccessTicks value={access} onChange={setAccess} />

      {error ? <p className={styles.error}>{error}</p> : null}
      {sent ? (
        <p className={styles.good}>
          Invitation emailed to {sent}. It lasts 72 hours. Ask them to check spam too.
        </p>
      ) : null}

      <button
        className={`${styles.button} ${styles.primary}`}
        onClick={trySend}
        disabled={!ready || busy}
      >
        {busy ? 'Sending…' : 'Send invitation'}
      </button>

      {/* ----- Revoked before: remind, and offer the old role (310) ----- */}
      {revokedBefore ? (
        <RevokedBefore
          person={revokedBefore}
          role={role}
          roomId={roomId}
          roomName={roomName}
          onCancel={() => setRevokedBefore(null)}
          onSend={(choice) => void send(choice)}
        />
      ) : null}
    </div>
  )
}

// ===== 2b. "This person was revoked before" (request 310) =====
// Same role and room as before: Invite again. Different: keep the old ones,
// or use the new ones. Cancel changes nothing.
function RevokedBefore({
  person,
  role,
  roomId,
  roomName,
  onCancel,
  onSend,
}: {
  person: StaffRow
  role: string
  roomId: number | null
  roomName: (id: number | null) => string
  onCancel: () => void
  // No choice: the role and room on the form.
  onSend: (choice?: { role: string; roomId: number | null }) => void
}) {
  const oldWords = `${roleLabel(person.role)}, ${roomName(person.room_id)}`
  const newWords = `${roleLabel(role)}, ${roomName(roomId)}`
  const same = person.role === role && person.room_id === roomId
  const day = new Date(person.revoked_at as string).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
  })
  return (
    <FloatingWindow
      title="This person was revoked before"
      why={`${person.full_name} was revoked on ${day}. Last time: ${oldWords}. ${same ? 'Invite them again?' : 'Keep that, or use the new role?'}`}
      onClose={onCancel}
    >
      <div className={windowStyles.buttons}>
        <button type="button" className={windowStyles.button} onClick={onCancel}>
          Cancel
        </button>
        {same ? (
          <button
            type="button"
            className={`${windowStyles.button} ${windowStyles.primary}`}
            onClick={() => onSend()}
          >
            Invite again
          </button>
        ) : (
          <>
            <button type="button" className={windowStyles.button} onClick={() => onSend()}>
              Use {newWords}
            </button>
            <button
              type="button"
              className={`${windowStyles.button} ${windowStyles.primary}`}
              onClick={() => onSend({ role: person.role, roomId: person.room_id })}
            >
              Keep {oldWords}
            </button>
          </>
        )}
      </div>
    </FloatingWindow>
  )
}

// ===== 3. The open invitations =====
const STATE_TAG = {
  waiting: ['Waiting', styles.tagGreen],
  expired: ['Expired', styles.tagRed],
  cancelled: ['Cancelled', styles.tagGrey],
} as const

function Invitations({
  client,
  invites,
  reload,
}: {
  client: SupabaseClient
  invites: InviteRow[]
  reload: () => Promise<void>
}) {
  const [cancelling, setCancelling] = useState<InviteRow | null>(null)
  const [copied, setCopied] = useState<number | null>(null)
  const [shownLink, setShownLink] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function copy(invite: InviteRow) {
    try {
      await navigator.clipboard.writeText(inviteLink(invite.email))
      setCopied(invite.id)
      setShownLink(null)
    } catch {
      // Copying is blocked here: show the link so it can be selected.
      setShownLink(invite.id)
    }
  }

  async function again(invite: InviteRow) {
    setError(null)
    const problem = await sendInviteAgain(client, invite.id)
    if (problem) setError(problem)
    else {
      const emailProblem = await emailInvite(client, invite.email)
      if (emailProblem) setError(emailProblem)
    }
    await reload()
  }

  return (
    <div className={styles.card}>
      <h3>Invitations</h3>
      {invites.length === 0 ? <p className={styles.muted}>No open invitations.</p> : null}
      {error ? <p className={styles.error}>{error}</p> : null}
      <div className={styles.list}>
        {invites.map((invite) => {
          const state = inviteState(invite)
          const [words, colour] = STATE_TAG[state]
          return (
            <div key={invite.id} className={styles.row}>
              <span className={styles.rowText}>
                <b>{invite.full_name}</b>
                <small>
                  {invite.email} · {roleLabel(invite.role)}
                </small>
                <small>
                  {state === 'waiting'
                    ? timeLeftWords(invite.expires_at)
                    : state === 'expired'
                      ? 'The link no longer works. Send it again.'
                      : 'The link no longer works.'}
                </small>
              </span>
              <span className={`${styles.tag} ${colour}`}>{words}</span>
              <div className={styles.buttons}>
                {state === 'waiting' ? (
                  <>
                    <button
                      className={`${styles.button} ${styles.small}`}
                      onClick={() => copy(invite)}
                    >
                      {copied === invite.id ? 'Copied' : 'Copy link'}
                    </button>
                    <button
                      className={`${styles.button} ${styles.small} ${styles.danger}`}
                      onClick={() => setCancelling(invite)}
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    className={`${styles.button} ${styles.small} ${styles.primary}`}
                    onClick={() => again(invite)}
                  >
                    Send again
                  </button>
                )}
              </div>
              {shownLink === invite.id ? (
                <div className={activityStyles.link}>{inviteLink(invite.email)}</div>
              ) : null}
            </div>
          )
        })}
      </div>

      {cancelling ? (
        <PinCheck
          title={`Cancel the invitation for ${cancelling.full_name}?`}
          explain="The link stops working. You can invite them again later."
          action="Cancel invitation"
          serious
          run={(pin) => cancelInvite(client, cancelling.id, pin)}
          onDone={async () => {
            setCancelling(null)
            await reload()
          }}
          onCancel={() => setCancelling(null)}
        />
      ) : null}
    </div>
  )
}
