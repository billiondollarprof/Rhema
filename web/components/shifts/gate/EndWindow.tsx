/*
 * The window that ends a shift.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: end a shift by itself.
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import FloatingWindow from '@/components/confirm/FloatingWindow'
import windowStyles from '@/components/confirm/FloatingWindow.module.css'
import TimePick, { type TimeChoice } from '../TimePick'
import { NEXT_IN_HOURS, addHours, dayAndTime, endShift, hoursWords } from '@/lib/shifts/shifts'

// ===== 7. End shift, and Sign out during a shift =====
export function EndWindow({
  client,
  signingOut,
  askNext,
  onCancel,
  onDone,
}: {
  client: SupabaseClient
  signingOut: boolean
  askNext: boolean
  onCancel: () => void
  onDone: () => Promise<void>
}) {
  const [from] = useState(() => new Date())
  const choices: TimeChoice[] = NEXT_IN_HOURS.map((h) => ({
    key: `n${h}`,
    words: `In ${hoursWords(h)} · ${dayAndTime(addHours(from, h))}`,
    when: addHours(from, h),
  }))
  const [nextStart, setNextStart] = useState<Date | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  // End shift must say the next start until the pattern is known.
  const mustSay = askNext && !signingOut

  async function finish(withNext: boolean) {
    if (busy) return
    setBusy(true)
    setProblem(null)
    const result = await endShift(
      client,
      signingOut ? 'sign_out' : 'end_shift',
      withNext ? nextStart : null,
    )
    if (result === 'need_next') {
      setProblem('Pick when your next shift starts.')
      setBusy(false)
      return
    }
    if (result) {
      setProblem(result)
      setBusy(false)
      return
    }
    await onDone()
  }

  const why = askNext
    ? signingOut
      ? 'You are about to end this shift. When is the next shift going to start?'
      : 'You will be signed out. When is the next shift going to start?'
    : signingOut
      ? 'You are about to end this shift and sign out.'
      : 'You will be signed out of this device.'

  return (
    <FloatingWindow
      title={signingOut ? 'Sign out and end this shift?' : 'End your shift?'}
      why={why}
      onClose={onCancel}
    >
      {askNext ? (
        <TimePick
          label="Next shift starts"
          choices={choices}
          startKey={null}
          min={addHours(from, 0.25)}
          max={addHours(from, 14 * 24)}
          onChange={setNextStart}
        />
      ) : null}
      {problem ? <p className={windowStyles.problem}>{problem}</p> : null}
      <div className={windowStyles.buttons}>
        <button type="button" className={windowStyles.button} disabled={busy} onClick={onCancel}>
          Cancel
        </button>
        {signingOut && askNext ? (
          <button
            type="button"
            className={windowStyles.button}
            disabled={busy}
            onClick={() => void finish(false)}
          >
            Skip
          </button>
        ) : null}
        <button
          type="button"
          className={`${windowStyles.button} ${windowStyles.primary}`}
          disabled={busy || (mustSay && !nextStart) || (signingOut && askNext && !nextStart)}
          onClick={() => void finish(true)}
        >
          {busy ? 'Ending…' : signingOut ? 'Sign out' : 'End shift'}
        </button>
      </div>
    </FloatingWindow>
  )
}
