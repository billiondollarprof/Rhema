/*
 * components/shifts/TimePick.tsx: a drop down of times, with "Pick a date
 * and time" at the bottom, for the shift windows (request 311).
 *
 * Why: Anthony, 2026-12-11: "the choices should be like a drop-down list...
 * with the drop-down arrow... they can select... or at the bottom... if it's
 * not in the list, then they will now choose a date... and the day... and
 * press enter." Pick, never type: the date and time box is a picker too.
 *
 * Never: send a time nobody picked. Until a time is picked, it says null.
 */
'use client'

import { useState } from 'react'
import windowStyles from '@/components/confirm/FloatingWindow.module.css'
import { fromTimeBox, toTimeBox } from '@/lib/shifts/shifts'

export type TimeChoice = { key: string; words: string; when: Date }

const PICK = 'pick'

export default function TimePick({
  label,
  choices,
  startKey,
  min,
  max,
  onChange,
}: {
  label: string
  choices: TimeChoice[]
  // The choice open at the start (the usual one), or none.
  startKey: string | null
  min: Date
  max: Date
  onChange: (when: Date | null) => void
}) {
  // ===== 1. Which line of the drop down is chosen =====
  const [mode, setMode] = useState<string>(startKey ?? '')
  const [picked, setPicked] = useState('')

  function choose(next: string) {
    setMode(next)
    if (next === PICK) {
      onChange(fromTimeBox(picked))
      return
    }
    onChange(choices.find((choice) => choice.key === next)?.when ?? null)
  }

  // ===== 2. The drop down, and the date and time box under it =====
  return (
    <>
      <select
        className={windowStyles.input}
        aria-label={label}
        value={mode}
        onChange={(event) => choose(event.target.value)}
      >
        {startKey === null ? (
          <option value="" disabled>
            {label}
          </option>
        ) : null}
        {choices.map((choice) => (
          <option key={choice.key} value={choice.key}>
            {choice.words}
          </option>
        ))}
        <option value={PICK}>Pick a date and time</option>
      </select>
      {mode === PICK ? (
        <input
          className={windowStyles.input}
          type="datetime-local"
          aria-label="Date and time"
          min={toTimeBox(min)}
          max={toTimeBox(max)}
          value={picked}
          onChange={(event) => {
            setPicked(event.target.value)
            onChange(fromTimeBox(event.target.value))
          }}
        />
      ) : null}
    </>
  )
}
