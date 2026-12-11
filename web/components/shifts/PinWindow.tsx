/*
 * components/shifts/PinWindow.tsx: the floating window that asks the admin's
 * own PIN before Allow, End shift or Restart (request 311).
 *
 * Why: Anthony, 2026-12-11: "the admin cannot stop any shift until the
 * admin enter their own PIN... every time a window asks for something, it
 * should always float and come to the middle." The PIN is checked by the
 * database (decide_shift, restart_after_shift), never here.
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
import type { ShiftResult } from '@/lib/shifts/shifts'

export default function PinWindow({
  title,
  why,
  action,
  danger,
  run,
  onDone,
  onCancel,
}: {
  title: string
  why: string
  // The word on the button, e.g. "End shift".
  action: string
  // Red for the action that takes access away.
  danger: boolean
  run: (pin: string) => Promise<ShiftResult>
  onDone: () => void
  onCancel: () => void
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
    <FloatingWindow title={title} why={why} onClose={onCancel}>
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
          Cancel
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
