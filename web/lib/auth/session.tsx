/*
 * lib/auth/session.tsx: who is using this device, and whether the screen is
 * locked. Every screen reads it; only this file changes it.
 *
 * Why: sign in has several steps (email code, first PIN, lock, switching
 * person at a shared desk). Keeping all of it in one place means the sign
 * in page, the lock page and the home page never disagree about the state.
 *
 * The states, in the order a person meets them:
 *   loading         working out who is here (a split second)
 *   not-configured  this build has no Supabase address (CI builds)
 *   signed-out      nobody is using the device: show the sign in page
 *   needs-pin       signed in with an email code, has no PIN yet (or is
 *                   choosing a new one after confirming it is them)
 *   confirm-email   the PIN is locked after 5 wrong tries, or they tapped
 *                   Forgot PIN: an email code proves it is them, then they
 *                   choose a new PIN (request 259, 2026-11-27)
 *   locked          signed in, but the PIN must be typed to carry on
 *   ready           signed in and unlocked
 *
 * Rules from Anthony (2026-10-28 and 29): lock after 15 minutes without use (10 minutes until 2026-10-31, 1 hour until 2026-11-08);
 * signed out of the device after 12 hours without use (24 until 2026-12-15); 5 wrong PINs means
 * confirm it is you with an email code, then choose a new PIN. The PIN is
 * checked by the database, and only an email code from the last 15 minutes
 * lets a new PIN replace an old one (migration pin_reset_by_email_code).
 *
 * Never: keep patient data here, and never decide what a person may see
 * from this state. It only decides which screen to show. What a person may
 * read is decided by RLS in the database, whatever this file says.
 *
 * Since Admin (request 112, 2026-10-30): a code can be asked for by any
 * email, and the database refuses one with no waiting invitation. The
 * first sign in uses the invitation. The app also tells the database when
 * a person is using it, for the admin's activity log.
 *
 * The database keeps the lock too (request 328, 2026-12-15): a session is
 * unlocked there only by the PIN, stays unlocked while "seen" comes every 3
 * minutes, and is locked by "end". A call refused with 423 shows the PIN.
 *
 * Its pieces are in types.ts, codeWords.ts, loadPerson.ts and forgetPerson.ts (request 363, 2026-12-23).
 */
'use client'
import { forgetPerson } from './forgetPerson'
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { EXPIRE_AFTER_MS, LOCK_AFTER_MS, isConfigured } from './config'
import { CHECK_CANCELLED, robotPass } from './robot-check'
import { rememberEmail } from '@/lib/auth/known-emails'
import { SERVER_LOCKED, adoptSession, clientFor, pendingClient } from './clients'
import {
  type DeviceAccount,
  getAccount,
  getActiveId,
  listAccounts,
  saveAccount,
  setActiveId,
  updateAccount,
} from './device-accounts'
import { type AuthState, type AuthStatus, type StaffMember, type UnlockResult } from './types'
import { loadStaff, pinState, type PinState } from './loadPerson'
import { LOCKED_WORDS, codeErrorMessage } from './codeWords'

// Kept reachable from here, so nobody who uses them had to change.
export { type AuthStatus, type StaffMember, type UnlockResult } from './types'

const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>')
  return value
}

// ===== 3. The provider every screen sits inside =====
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading')
  const [account, setAccount] = useState<DeviceAccount | null>(null)
  const [staff, setStaff] = useState<StaffMember | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [client, setClient] = useState<SupabaseClient | null>(null)
  // Forgot PIN was tapped: after the email code, choose a new PIN even
  // though one exists. Kept outside the screens, so a new screen keeps it.
  const resetAsked = useRef(false)
  const [pinLocked, setPinLocked] = useState(false)

  // ----- 3a. Sign one person out of this device only -----
  const signOutHere = useCallback(async (id: string, why: string | null) => {
    await forgetPerson(id)
    setAccount(null)
    setStaff(null)
    setClient(null)
    setNotice(why)
    setStatus('signed-out')
  }, [])

  // ----- 3b. Make one remembered person the one using the device -----
  // `known`: the staff row when the caller has just read it (a fresh sign
  // in), so it is not asked for twice (request 188, 2026-11-16).
  // `fresh`: the person has just used an email code, so a locked or
  // forgotten PIN can be replaced now (request 259).
  const activate = useCallback(
    async (id: string, known?: StaffMember, fresh = false) => {
      const remembered = getAccount(id)
      const personClient = clientFor(id)
      const { data } = await personClient.auth.getSession()
      if (!remembered || !data.session) {
        await signOutHere(id, 'Please sign in again.')
        return
      }

      // The staff row and "has a PIN" are asked at the same time, not one
      // after the other: on a slow network each question costs a second.
      const [asked, pinAsked] = await Promise.all([
        known ?? loadStaff(personClient, id),
        pinState(personClient),
      ])
      // No network (request 224): carry on with what this device last read,
      // so nobody is signed out, and nothing is lost, because of the network.
      const member =
        asked === 'offline' ? ((remembered.member as StaffMember | undefined) ?? null) : asked
      const pin: PinState =
        pinAsked === 'offline' ? (remembered.hasPin === false ? 'none' : 'set') : pinAsked
      if (!member && asked === 'offline') {
        // Never read before on this device: nothing to work with yet.
        setNotice('No network. Connect once to open the app.')
        setStatus('signed-out')
        return
      }
      if (!member) {
        await signOutHere(id, 'This account is switched off. Ask your administrator.')
        return
      }

      setActiveId(id)
      setClient(personClient)
      setStaff(member)
      const idleTooLong = Date.now() - remembered.lastActive > LOCK_AFTER_MS
      const current = {
        ...remembered,
        name: member.full_name,
        role: member.role,
        member,
        hasPin: pin !== 'none',
      }
      saveAccount(current)
      setAccount(current)

      setPinLocked(pin === 'locked')
      if (pin === 'none') setStatus('needs-pin')
      // Locked or forgotten, and the email code has just been used: choose
      // a new PIN now.
      else if (fresh && (pin === 'locked' || resetAsked.current)) setStatus('needs-pin')
      // Locked: an email code first. Nobody is signed out, nothing is lost.
      else if (pin === 'locked') {
        setNotice(LOCKED_WORDS)
        setStatus('confirm-email')
      } else if (remembered.locked || idleTooLong) setStatus('locked')
      else setStatus('ready')
    },
    [signOutHere],
  )

  // ----- 3c. A fresh session from a code or a link -----
  const finishSignIn = useCallback(
    async (session: Session): Promise<string | null> => {
      const personClient = await adoptSession(session)
      // A first sign in after an invitation turns it into a staff account
      // (Admin, request 112). Anybody else: nothing changes.
      await personClient.rpc('accept_my_invite')
      const member = await loadStaff(personClient, session.user.id)
      if (member === 'offline') {
        await signOutHere(session.user.id, null)
        return 'No network. Check the connection and try again.'
      }
      if (!member) {
        await signOutHere(session.user.id, null)
        return 'This email is not set up as hospital staff. Ask your administrator.'
      }
      // This computer remembers the email for next time (Anthony, 2026-11-12).
      rememberEmail(session.user.email ?? '')
      saveAccount({
        id: member.id,
        name: member.full_name,
        email: session.user.email ?? '',
        role: member.role,
        lastActive: Date.now(),
        locked: false,
      })
      setNotice(null)
      await activate(member.id, member, true)
      return null
    },
    [activate, signOutHere],
  )

  // ----- 3d. On opening the app: tidy up, then pick up where we were -----
  useEffect(() => {
    async function start() {
      if (!isConfigured) {
        setStatus('not-configured')
        return
      }

      // Anybody unused for 12 hours is signed out of this device.
      for (const remembered of listAccounts()) {
        if (Date.now() - remembered.lastActive > EXPIRE_AFTER_MS) {
          await signOutHere(remembered.id, null)
        }
      }

      // Arriving from the sign in link in an email.
      if (window.location.hash.includes('access_token')) {
        const { data } = await pendingClient().auth.getSession()
        window.history.replaceState(null, '', window.location.pathname)
        if (data.session) {
          await finishSignIn(data.session)
          return
        }
      }

      const activeId = getActiveId()
      if (activeId && getAccount(activeId)) await activate(activeId)
      else setStatus('signed-out')
    }
    // Whatever goes wrong while starting (a slow or blocked network, an
    // error), the person reaches the sign in screen and never a screen that
    // stays on the logo for ever. Nothing is wiped here.
    start().catch(() => setStatus((now) => (now === 'loading' ? 'signed-out' : now)))
  }, [activate, finishSignIn, signOutHere])

  // ----- 3e. Lock after 15 minutes without use (LOCK_AFTER_MS) -----
  const lastTouch = useRef(0)
  useEffect(() => {
    if (status !== 'ready' || !account) return
    const id = account.id

    function touched() {
      // Write at most every 15 seconds, not on every tap.
      if (Date.now() - lastTouch.current < 15000) return
      lastTouch.current = Date.now()
      updateAccount(id, { lastActive: Date.now() })
    }
    touched()

    // Locked here after 15 minutes, or locked in another tab of this browser
    // (request 327c: Lock in one tab left the others open).
    function checkIdle() {
      const remembered = getAccount(id)
      if (remembered && (remembered.locked || Date.now() - remembered.lastActive > LOCK_AFTER_MS)) {
        updateAccount(id, { locked: true })
        setStatus('locked')
      }
    }

    // A phone pauses the timer while the app is in the background, so the
    // lock is checked again the moment the app comes back to the front
    // (Anthony, 2026-11-08: "the instant lock should still be working").
    function cameBack() {
      if (document.visibilityState === 'visible') checkIdle()
    }

    window.addEventListener('pointerdown', touched)
    window.addEventListener('keydown', touched)
    document.addEventListener('visibilitychange', cameBack)
    // Another tab changed the remembered accounts (a lock or a switch):
    // check at once instead of waiting for the timer.
    window.addEventListener('storage', checkIdle)
    const timer = window.setInterval(checkIdle, 15000)
    return () => {
      window.removeEventListener('pointerdown', touched)
      window.removeEventListener('keydown', touched)
      document.removeEventListener('visibilitychange', cameBack)
      window.removeEventListener('storage', checkIdle)
      window.clearInterval(timer)
    }
  }, [status, account])

  // ----- 3e1b. The database says the PIN lock is on (request 328) -----
  // The session's PIN was not typed with the database, or its 20 minutes
  // ran out: the PIN screen shows. Waiting saves stay in the outbox.
  useEffect(() => {
    if (status !== 'ready' || !account) return
    const id = account.id
    function serverLocked(event: Event) {
      if ((event as CustomEvent<string>).detail !== id) return
      updateAccount(id, { locked: true })
      setStatus('locked')
    }
    window.addEventListener(SERVER_LOCKED, serverLocked)
    return () => window.removeEventListener(SERVER_LOCKED, serverLocked)
  }, [status, account])

  // ----- 3e2. Fresh staff details: on request, and on coming back -----
  // A change the admin makes (a new room, a new tick) shows without
  // closing the app (Anthony, 2026-11-08: "I gave myself a room, came back,
  // it is still saying the same thing").
  const refreshStaff = useCallback(async () => {
    if (!client || !account) return
    const member = await loadStaff(client, account.id)
    if (member && member !== 'offline') setStaff(member)
  }, [client, account])

  useEffect(() => {
    if (status !== 'ready') return
    function cameBack() {
      if (document.visibilityState === 'visible') void refreshStaff()
    }
    document.addEventListener('visibilitychange', cameBack)
    return () => document.removeEventListener('visibilitychange', cameBack)
  }, [status, refreshStaff])

  // ----- 3f. Signed in and signed out times, for the activity log -----
  // While a person uses the app, it tells the database "seen" every 3
  // minutes. Locking, signing out or switching person ends the stretch.
  useEffect(() => {
    if (status !== 'ready' || !client) return
    // A Supabase request only goes out once .then() is called on it.
    const tell = (kind: string) => client.rpc('note_presence', { kind }).then(() => undefined)
    const seen = () => tell('seen')
    seen()
    const timer = window.setInterval(seen, 3 * 60 * 1000)
    return () => {
      window.clearInterval(timer)
      tell('end')
    }
  }, [status, client])

  // ===== 4. The actions screens can call =====
  const requestCode = useCallback(async (email: string) => {
    // The robot check (request 284). No site key in this build: no check.
    let captchaToken: string | undefined
    try {
      captchaToken = await robotPass()
    } catch (problem) {
      // Cancel on the check (request 301): nothing sent, nothing wrong.
      if (problem instanceof Error && problem.message === CHECK_CANCELLED) return CHECK_CANCELLED
      return 'The security check did not load. Check the internet and try again.'
    }
    const { error } = await pendingClient().auth.signInWithOtp({
      email,
      options: {
        captchaToken,
        // On, because an invited person has no sign in account yet. The
        // database refuses any email without a waiting invitation.
        shouldCreateUser: true,
        emailRedirectTo: `${window.location.origin}/sign-in/`,
      },
    })
    if (!error) return null
    // The error code only, never the email, so the browser log holds no
    // personal details.
    console.warn(`Sign in code request refused: ${error.code ?? error.status}`)
    // The database refusing an email with no invitation comes back as a
    // bare 500 with no code.
    const code = error.code ?? (error.status === 500 ? 'unexpected_failure' : undefined)
    return codeErrorMessage(code, 'The code could not be sent. Try again.')
  }, [])

  const verifyCode = useCallback(
    async (email: string, code: string) => {
      const { data, error } = await pendingClient().auth.verifyOtp({
        email,
        token: code,
        type: 'email',
      })
      if (error || !data.session) {
        return codeErrorMessage(error?.code ?? 'otp_expired', 'That code did not work.')
      }
      return finishSignIn(data.session)
    },
    [finishSignIn],
  )

  const setPin = useCallback(
    async (pin: string) => {
      if (!client) return 'Please sign in again.'
      const { error } = await client.rpc('set_my_pin', { pin })
      if (error?.message === 'fresh_sign_in_needed') {
        // The email code is more than 15 minutes old: ask for a new one.
        setNotice('That took a while. Confirm it is you with a new code, then choose your PIN.')
        setStatus('confirm-email')
        return null
      }
      if (error) return 'The PIN could not be saved. Try again.'
      if (account) updateAccount(account.id, { locked: false, lastActive: Date.now() })
      resetAsked.current = false
      setPinLocked(false)
      setStatus('ready')
      return null
    },
    [client, account],
  )

  const unlock = useCallback(
    async (pin: string): Promise<UnlockResult> => {
      if (!client || !account) return 'wrong'
      const { data, error } = await client.rpc('check_my_pin', { pin })
      if (error) return 'wrong'
      if (data === 'ok') {
        updateAccount(account.id, { locked: false, lastActive: Date.now() })
        setStatus('ready')
        return 'ok'
      }
      if (data === 'locked') {
        // Not signed out any more (request 259): straight to the email code.
        setPinLocked(true)
        setNotice(LOCKED_WORDS)
        setStatus('confirm-email')
        return 'locked-out'
      }
      if (data === 'no_pin') {
        setStatus('needs-pin')
        return 'ok'
      }
      return 'wrong'
    },
    [client, account],
  )

  // Forgot PIN, from the lock screen (request 259).
  const forgotPin = useCallback(() => {
    resetAsked.current = true
    setNotice(null)
    setStatus('confirm-email')
  }, [])

  const cancelForgotPin = useCallback(() => {
    resetAsked.current = false
    setNotice(null)
    setStatus('locked')
  }, [])

  const lock = useCallback(() => {
    if (!account) return
    updateAccount(account.id, { locked: true })
    setStatus('locked')
  }, [account])

  const switchTo = useCallback(
    async (id: string) => {
      if (account) updateAccount(account.id, { locked: true })
      // Whoever steps up must type their own PIN first.
      updateAccount(id, { locked: true })
      setStatus('loading')
      await activate(id)
    },
    [account, activate],
  )

  const useAnotherAccount = useCallback(() => {
    if (account) updateAccount(account.id, { locked: true })
    setActiveId(null)
    setAccount(null)
    setStaff(null)
    setClient(null)
    setNotice(null)
    resetAsked.current = false
    setStatus('signed-out')
  }, [account])

  const signOut = useCallback(async () => {
    if (account) await signOutHere(account.id, null)
  }, [account, signOutHere])

  return (
    <AuthContext.Provider
      value={{
        status,
        account,
        staff,
        notice,
        client,
        requestCode,
        verifyCode,
        setPin,
        refreshStaff,
        unlock,
        forgotPin,
        cancelForgotPin,
        pinLocked,
        lock,
        switchTo,
        useAnotherAccount,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
