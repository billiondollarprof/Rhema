/*
 * The window that asks to stay on longer.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: extend a shift by itself.
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import CodeBoxes from '@/components/auth/CodeBoxes'
import FloatingWindow from '@/components/confirm/FloatingWindow'
import windowStyles from '@/components/confirm/FloatingWindow.module.css'
import TimePick, { type TimeChoice } from '../TimePick'
import { PIN_LENGTH } from '@/lib/auth/config'
import { EXTEND_HOURS, addHours, dayAndTime, extendShift, hoursWords } from '@/lib/shifts/shifts'

// ===== 8. Extend shift: how much longer, and the PIN =====
export function ExtendWindow({
  client,
  endsAt,
  onCancel,
  onLocked,
  onDone,
}: {
  client: SupabaseClient
  endsAt: Date
  onCancel: () => void
  onLocked: () => Promise<void>
  onDone: () => Promise<void>
}) {
  // From the end of the shift, or from now when the end has passed.
  const [from] = useState(() => new Date(Math.max(endsAt.getTime(), Date.now())))
  const choices: TimeChoice[] = EXTEND_HOURS.map((h) => ({
    key: `e${h}`,
    words: `${hoursWords(h)} more · ends ${dayAndTime(addHours(from, h))}`,
    when: addHours(from, h),
  }))
  const [newEnd, setNewEnd] = useState<Date | null>(() => choices[0].when)
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  async function extend(typed: string) {
    if (busy || !newEnd || typed.length !== PIN_LENGTH) return
    setBusy(true)
    setProblem(null)
    const result = await extendShift(client, newEnd, typed)
    setPin('')
    if (result === 'locked') {
      await onLocked()
      return
    }
    if (result) {
      setProblem(result)
      setBusy(false)
      return
    }
    await onDone()
  }

  return (
    <FloatingWindow
      title="Extend your shift"
      why="The admin will see that your shift was extended. Type your PIN to confirm."
      onClose={onCancel}
    >
      <TimePick
        label="Extend by"
        choices={choices}
        startKey="e1"
        min={addHours(from, 0.25)}
        max={addHours(new Date(), 96)}
        onChange={setNewEnd}
      />
      <CodeBoxes
        length={PIN_LENGTH}
        value={pin}
        onChange={setPin}
        onComplete={(typed) => void extend(typed)}
        secret
        label="Your PIN"
      />
      {problem ? <p className={windowStyles.problem}>{problem}</p> : null}
      <div className={windowStyles.buttons}>
        <button type="button" className={windowStyles.button} disabled={busy} onClick={onCancel}>
          Cancel
        </button>
        <button
          type="button"
          className={`${windowStyles.button} ${windowStyles.primary}`}
          disabled={busy || !newEnd || pin.length !== PIN_LENGTH}
          onClick={() => void extend(pin)}
        >
          {busy ? 'Checking…' : 'Extend shift'}
        </button>
      </div>
    </FloatingWindow>
  )
}
