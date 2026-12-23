/*
 * Sign in: confirm it is you, when the PIN is already set.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: keep or show a PIN.
 */
'use client'

import { useState } from 'react'
import CodeBoxes from '@/components/auth/CodeBoxes'
import styles from '@/components/auth/Auth.module.css'
import { CODE_LENGTH } from '@/lib/auth/config'
import { CHECK_CANCELLED } from '@/lib/auth/robot-check'
import { useAuth } from '@/lib/auth/session'
import { Shell } from './Shell'

// ===== 5. Confirm it is you: an email code, then a new PIN =====
// The email the person was invited with is already in the box (this device
// knows it), and only that email is accepted here, so the code always goes
// to the inbox of the person whose PIN it is. After the code, the app
// opens "Choose your PIN" (the session does that, lib/auth/session.tsx).
export function ConfirmItIsYou() {
  const auth = useAuth()
  const theirs = (auth.account?.email ?? '').trim().toLowerCase()
  const [email, setEmail] = useState(auth.account?.email ?? '')
  const [sent, setSent] = useState(false)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const name = auth.account?.name ?? ''

  async function sendCode() {
    const typed = email.trim().toLowerCase()
    if (theirs && typed !== theirs) {
      setError(`That is not the email ${name} was invited with.`)
      return
    }
    setBusy(true)
    setError(null)
    const problem = await auth.requestCode(typed)
    setBusy(false)
    // Cancel on the check: back to the email, nothing said (request 301).
    if (problem === CHECK_CANCELLED) return
    if (problem) setError(problem)
    else {
      setCode('')
      setSent(true)
    }
  }

  async function checkCode(typed: string) {
    setBusy(true)
    setError(null)
    const problem = await auth.verifyCode(email.trim().toLowerCase(), typed)
    setBusy(false)
    if (problem) {
      setError(problem)
      setCode('')
    }
  }

  // Back: to the PIN boxes when the PIN still works (Forgot PIN), or to
  // the list of names when it is locked.
  const back = auth.pinLocked ? (
    <button className={`${styles.button} ${styles.quiet}`} onClick={auth.useAnotherAccount}>
      Sign in as someone else
    </button>
  ) : (
    <button className={`${styles.button} ${styles.quiet}`} onClick={auth.cancelForgotPin}>
      Back to the PIN
    </button>
  )

  if (sent) {
    return (
      <Shell title="Enter your code" lead="">
        <p className={styles.lead}>
          We sent a {CODE_LENGTH} digit code to
          <br />
          <b>{email.trim()}</b>
        </p>
        <CodeBoxes
          length={CODE_LENGTH}
          value={code}
          onChange={setCode}
          onComplete={checkCode}
          label="Email code"
          autoFocus
        />
        {error ? <p className={styles.error}>{error}</p> : null}
        <button
          className={`${styles.button} ${styles.primary}`}
          disabled={code.length !== CODE_LENGTH || busy}
          onClick={() => checkCode(code)}
        >
          {busy ? 'Checking…' : 'Carry on'}
        </button>
        <button className={`${styles.button} ${styles.quiet}`} onClick={() => setSent(false)}>
          Send the code again
        </button>
        {back}
      </Shell>
    )
  }

  const looksRight = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())
  return (
    <Shell
      title="Confirm it is you"
      lead={`We will send a code to the email ${name || 'you'} ${name ? 'was' : 'were'} invited with. Then you choose a new PIN.`}
    >
      {auth.notice ? <p className={styles.error}>{auth.notice}</p> : null}
      <label className={styles.label} htmlFor="confirm-email">
        Work email
      </label>
      <input
        id="confirm-email"
        className={styles.input}
        type="email"
        inputMode="email"
        autoComplete="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && looksRight && !busy) void sendCode()
        }}
      />
      {error ? <p className={styles.error}>{error}</p> : null}
      <button
        className={`${styles.button} ${styles.primary}`}
        disabled={!looksRight || busy}
        onClick={sendCode}
      >
        {busy ? 'Sending…' : 'Send me a code'}
      </button>
      {back}
    </Shell>
  )
}
