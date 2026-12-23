/*
 * components/shifts/ShiftGate.tsx: the shift, for everybody who is not an
 * admin (request 311). It sits in the frame of every screen.
 *
 * Why: Anthony, 2026-12-11: "you should ask them when is their session
 * expiring... maybe 5 minutes later, that screen appears... even if their
 * screen get locked and they open it, the only screen they are seeing is the
 * floated window... 30 minutes to their shift expiry... show them that they
 * should get ready to close... with a countdown... a grace of 1 hour...
 * countdown in red. Once that 1 hour is done, the system automatically log
 * them out... end the shift becomes the primary button... end the shift
 * works like sign out... extend the shift... asks them for their PIN... when
 * they click on sign out, the system tells them that they are about to end
 * this shift. When is the next shift going to start? They can put it and
 * they can ignore... But if they click end shift, they cannot ignore."
 *
 * What it does, in order:
 *   1. Asks the database for this person's shift: on opening, every 2
 *      minutes, and when the app comes back to the front.
 *   2. No shift: 5 minutes after sign in, a window that cannot be closed
 *      asks when the shift ends.
 *   3. 30 minutes before the end: a bar with a countdown, End shift and
 *      Extend shift. After the end: the same bar in red, counting the hour
 *      of grace. When the hour is up: the shift ends and they are signed out.
 *   4. End shift asks when the next shift starts (until the pattern is
 *      known), then signs out. Sign out asks the same, and Skip is allowed.
 *   5. Extend shift asks how much longer, and the PIN.
 *
 * Never: decide who may do what (the database does), keep a PIN, or block
 * an admin. With no network it asks nothing and blocks nothing.
 *
 * Its pieces are in gate/ (request 363, 2026-12-23).
 */
'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import styles from './shifts.module.css'
import { useAuth } from '@/lib/auth/session'
import {
  ASK_AFTER_MS,
  GRACE_MS,
  WARN_MS,
  countdown,
  endShift,
  loadMyShift,
  setSignOutAsker,
  type MyShift,
} from '@/lib/shifts/shifts'
import { type Window, writeTime, endKey, askKey, readTime } from './gate/remember'
import { StartWindow } from './gate/StartWindow'
import { EndWindow } from './gate/EndWindow'
import { ExtendWindow } from './gate/ExtendWindow'

// The last answer, kept between screens: each screen mounts the frame
// again, and moving between screens must not ask the database every time.
let lastAnswer: { staffId: string; shift: MyShift; at: number } | null = null

export default function ShiftGate({
  client,
  staffId,
}: {
  client: SupabaseClient
  staffId: string
}) {
  const auth = useAuth()
  const [shift, setShift] = useState<MyShift | null>(() =>
    lastAnswer?.staffId === staffId ? lastAnswer.shift : null,
  )
  const [now, setNow] = useState(() => Date.now())
  const [open, setOpen] = useState<Window>(null)
  const endingNow = useRef(false)

  // ===== 2. Ask the database, now and again =====
  const load = useCallback(
    async (fresh = true) => {
      // Asked less than a minute ago, on another screen: that answer stands.
      if (!fresh && lastAnswer?.staffId === staffId && Date.now() - lastAnswer.at < 60_000) return
      const found = await loadMyShift(client)
      if (found && found !== 'stopped') lastAnswer = { staffId, shift: found, at: Date.now() }
      // The admin ended this shift: nothing works until the admin restarts
      // them, so they are signed out now.
      if (found === 'stopped') await auth.signOut()
      else if (found) setShift(found)
    },
    [client, auth, staffId],
  )

  useEffect(() => {
    // A moment after the screen draws, not during it.
    const first = window.setTimeout(() => void load(false), 0)
    const timer = window.setInterval(() => void load(), 2 * 60 * 1000)
    const cameBack = () => {
      if (document.visibilityState === 'visible') void load()
    }
    document.addEventListener('visibilitychange', cameBack)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', cameBack)
    }
  }, [load])

  // The clock for the countdown, once a second.
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  // ===== 3. Signing out, after the shift has ended =====
  const signOutNow = useCallback(async () => {
    writeTime(endKey(staffId), null)
    writeTime(askKey(staffId), null)
    await auth.signOut()
  }, [auth, staffId])

  // ===== 4. What the time says =====
  const working = shift?.needsShift === true
  const openShift = working ? shift.open : null
  const endsAt = openShift ? openShift.endsAt.getTime() : null

  useEffect(() => {
    if (!working) return
    if (endsAt !== null) {
      // A shift is open: remember its end, and stop the "no shift" clock.
      writeTime(endKey(staffId), endsAt)
      writeTime(askKey(staffId), null)
      // The hour of grace is over: the shift ends and they are signed out.
      if (now > endsAt + GRACE_MS && !endingNow.current) {
        endingNow.current = true
        void endShift(client, 'time_up', null).then(signOutNow)
      }
      return
    }
    // No shift open. One ran out while the app was shut: sign out.
    const lastEnd = readTime(endKey(staffId))
    if (lastEnd !== null && now > lastEnd + GRACE_MS && !endingNow.current) {
      endingNow.current = true
      void signOutNow()
      return
    }
    // Otherwise remember when they first came in without a shift: the
    // window asks 5 minutes later (section 5).
    if (readTime(askKey(staffId)) === null) writeTime(askKey(staffId), now)
  }, [working, endsAt, now, staffId, client, signOutNow])

  // Sign out in the menu asks first while a shift is open.
  useEffect(() => {
    if (!openShift) return
    setSignOutAsker(() => {
      setOpen('signout')
      return true
    })
    return () => setSignOutAsker(null)
  }, [openShift])

  if (!working) return null

  // ===== 5. The bar: 30 minutes before the end, and the hour of grace =====
  const left = endsAt === null ? null : endsAt - now
  const showBar = left !== null && left <= WARN_MS
  const overdue = left !== null && left <= 0
  // No shift open, 5 minutes after they came in without one: ask.
  const noShiftSince = endsAt === null ? readTime(askKey(staffId)) : null
  const askStart = noShiftSince !== null && now - noShiftSince >= ASK_AFTER_MS

  return (
    <>
      {showBar ? (
        <div className={`${styles.bar} ${overdue ? styles.barRed : ''}`} role="status">
          <p className={styles.barText}>
            {overdue ? (
              <>
                <span className={styles.barFirst}>Your shift has ended.</span>
                <span>You are signed out in</span>{' '}
                <b>{countdown((endsAt ?? now) + GRACE_MS - now)}</b>
              </>
            ) : (
              <>
                <span>Your shift ends in</span> <b>{countdown(left)}</b>
              </>
            )}
          </p>
          <div className={styles.barButtons}>
            <button type="button" className={styles.barButton} onClick={() => setOpen('extend')}>
              Extend shift
            </button>
            <button
              type="button"
              className={`${styles.barButton} ${styles.barPrimary}`}
              onClick={() => setOpen('end')}
            >
              End shift
            </button>
          </div>
        </div>
      ) : null}

      {askStart ? (
        <StartWindow client={client} usualHours={shift.usualHours} onDone={() => load()} />
      ) : null}
      {open === 'end' || open === 'signout' ? (
        <EndWindow
          client={client}
          signingOut={open === 'signout'}
          askNext={shift.askNext}
          onCancel={() => setOpen(null)}
          onDone={signOutNow}
        />
      ) : null}
      {open === 'extend' && openShift ? (
        <ExtendWindow
          client={client}
          endsAt={openShift.endsAt}
          onCancel={() => setOpen(null)}
          onLocked={signOutNow}
          onDone={async () => {
            await load()
            setOpen(null)
          }}
        />
      ) : null}
    </>
  )
}
