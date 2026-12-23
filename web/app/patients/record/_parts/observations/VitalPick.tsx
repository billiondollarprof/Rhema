/*
 * Pick a vital sign's value instead of typing it.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: leave out typing another value.
 */
'use client'

import { useMemo, useState } from 'react'
import lineStyles from '../lines.module.css'
import recordFileStyles from '../files.module.css'
import SearchSelect from '@/components/options/SearchSelect'
import { type Range, numbersOf } from './readings'

// ===== One vital sign box: pick a number, or type one with Other =====
// ===== An "Other" vital sign's box (request 236) =====
// A list of the numbers typed before, with Other to type a new one; with
// none yet, a plain number box.
export function ExtraPick({
  id,
  numbers,
  value,
  onChange,
}: {
  id: string
  numbers: string[]
  value: string
  onChange: (value: string) => void
}) {
  const [typing, setTyping] = useState(numbers.length === 0)
  if (typing) {
    return (
      <div className={recordFileStyles.vitalTyping}>
        <input
          id={id}
          className={lineStyles.input}
          inputMode="decimal"
          placeholder="Type the number"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        {numbers.length ? (
          <button
            type="button"
            className={recordFileStyles.linkButton}
            onClick={() => setTyping(false)}
          >
            Back to the list
          </button>
        ) : null}
      </div>
    )
  }
  return (
    <SearchSelect
      id={id}
      value={value}
      placeholder="Choose"
      options={numbers.map((number) => ({ value: number, label: number }))}
      focusSearch={false}
      onChange={onChange}
      onOther={(typed) => {
        if (typed) onChange(typed)
        else setTyping(true)
      }}
    />
  )
}

export function VitalPick({
  id,
  range,
  value,
  onChange,
  invalid = false,
}: {
  id: string
  range: Range
  value: string
  onChange: (value: string) => void
  // A value the database would refuse: the box shows red (request 252).
  invalid?: boolean
}) {
  // Other with nothing typed: a box to type the number in.
  const [typing, setTyping] = useState(false)
  const options = useMemo(
    () => numbersOf(range).map((number) => ({ value: number, label: number })),
    [range],
  )

  if (typing) {
    return (
      <div className={recordFileStyles.vitalTyping}>
        <input
          id={id}
          className={lineStyles.input}
          inputMode="decimal"
          autoFocus
          aria-invalid={invalid ? 'true' : undefined}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          type="button"
          className={recordFileStyles.linkButton}
          onClick={() => setTyping(false)}
        >
          Back to the list
        </button>
      </div>
    )
  }
  return (
    <SearchSelect
      id={id}
      value={value}
      placeholder={`e.g. ${range.start}`}
      options={options}
      startAt={range.start}
      focusSearch={false}
      invalid={invalid}
      onChange={onChange}
      onOther={(typed) => {
        if (typed) onChange(typed)
        else setTyping(true)
      }}
    />
  )
}
