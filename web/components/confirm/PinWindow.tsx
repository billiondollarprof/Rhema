/*
 * components/confirm/PinWindow.tsx: the floating window that says what is
 * about to happen, then asks for the person's own PIN (request 334).
 *
 * Why: Anthony, 2026-12-15: "the moment they want to enter PIN, their mind
 * will try to reason. So if they will try to do something by mistake, they
 * will stop." Used by Admit, Stop or Start messages, Pregnancy ended another
 * way, Cancel this bill, Cancel this lab result, Disconnect Google Drive and
 * switching a message on or off. The PIN is checked by the database, never
 * here.
 *
 * Never: keep the PIN after it is sent, or act when Cancel is pressed.
 */
'use client'

import { useState } from 'react'
import CodeBoxes from '@/components/auth/CodeBoxes'
import FloatingWindow from '@/components/confirm/FloatingWindow'
import windowStyles from '@/components/confirm/FloatingWindow.module.css'
import { PIN_LENGTH } from '@/lib/auth/config'
import { useAuth } from '@/lib/auth/session'
import type { PinResult } from '@/lib/pin/pin'

export default function PinWindow({
  title,
  why,
  action,
  danger,
  run,
  onDone,
  onCancel,
  keepWords = 'Cancel',
  children,
}: {
  title: string
  // One or two plain lines on what is about to happen and why.
  why: string
  // The word on the button, e.g. "Admit".
  action: string
  // Red for an action that cancels or takes something away.
  danger: boolean
  run: (pin: string) => Promise<PinResult>
  onDone: () => void
  onCancel: () => void
  // The word on the button that leaves things as they are. "Keep it" where
  // the action itself is a cancel, so two buttons never both say Cancel.
  keepWords?: string
  // Anything asked before the PIN, e.g. the reason for cancelling.
  children?: React.ReactNode
}) {
  const auth = useAuth()
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  // ===== 1. Send the PIN once; the database decides =====
  async function confirm(typed: string) {
    if (busy || typed.length !== PIN_LENGTH) return
    setBusy(true)
    setProblem(null)
    const result = await run(typed)
    setPin('')
    setBusy(false)
    if (result === null) onDone()
    // Five wrong PINs: the same as the lock screen, sign in again.
    else if (result === 'locked') await auth.signOut()
    else setProblem(result)
  }

  // ===== 2. The window =====
  return (
    <FloatingWindow title={title} why={why} onClose={() => (busy ? undefined : onCancel())}>
      {children}
      <CodeBoxes
        length={PIN_LENGTH}
        value={pin}
        onChange={setPin}
        onComplete={(typed) => void confirm(typed)}
        secret
        label="Your PIN"
        autoFocus
      />
      {problem ? <p className={windowStyles.problem}>{problem}</p> : null}
      <div className={windowStyles.buttons}>
        <button type="button" className={windowStyles.button} disabled={busy} onClick={onCancel}>
          {keepWords}
        </button>
        <button
          type="button"
          className={`${windowStyles.button} ${danger ? windowStyles.danger : windowStyles.primary}`}
          disabled={busy || pin.length !== PIN_LENGTH}
          onClick={() => void confirm(pin)}
        >
          {busy ? 'Checking…' : action}
        </button>
      </div>
    </FloatingWindow>
  )
}
