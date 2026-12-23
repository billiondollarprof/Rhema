/*
 * The window that starts a shift.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: start a shift by itself.
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import FloatingWindow from '@/components/confirm/FloatingWindow'
import windowStyles from '@/components/confirm/FloatingWindow.module.css'
import TimePick, { type TimeChoice } from '../TimePick'
import { SHIFT_HOURS, addHours, dayAndTime, hoursWords, startShift } from '@/lib/shifts/shifts'

// ===== 6. "When does your shift end?" (cannot be closed) =====
export function StartWindow({
  client,
  usualHours,
  onDone,
}: {
  client: SupabaseClient
  usualHours: number | null
  onDone: () => Promise<void>
}) {
  const [from] = useState(() => new Date())
  const hours =
    usualHours && !SHIFT_HOURS.includes(usualHours) ? [usualHours, ...SHIFT_HOURS] : SHIFT_HOURS
  const choices: TimeChoice[] = hours.map((h) => ({
    key: `h${h}`,
    words: `${h === usualHours ? 'Your usual, ' : ''}${hoursWords(h)} · ends ${dayAndTime(addHours(from, h))}`,
    when: addHours(from, h),
  }))
  const startKey = `h${usualHours ?? 12}`
  const [chosen, setChosen] = useState<Date | null>(
    () => choices.find((choice) => choice.key === startKey)?.when ?? null,
  )
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  async function start() {
    if (!chosen || busy) return
    setBusy(true)
    setProblem(null)
    const result = await startShift(client, chosen)
    if (result) {
      setProblem(result)
      setBusy(false)
      return
    }
    await onDone()
  }

  return (
    <FloatingWindow
      title="When does your shift end?"
      why="The app reminds you 30 minutes before your shift ends."
      // It cannot be closed: everybody but the admin works in a shift.
      onClose={() => undefined}
    >
      <TimePick
        label="Shift ends"
        choices={choices}
        startKey={startKey}
        min={addHours(from, 0.25)}
        max={addHours(from, 96)}
        onChange={setChosen}
      />
      {problem ? <p className={windowStyles.problem}>{problem}</p> : null}
      <div className={windowStyles.buttons}>
        <button
          type="button"
          className={`${windowStyles.button} ${windowStyles.primary}`}
          disabled={!chosen || busy}
          onClick={() => void start()}
        >
          {busy ? 'Starting…' : 'Start shift'}
        </button>
      </div>
    </FloatingWindow>
  )
}
