/*
 * One line of a bill, typed or picked by the doctor.
 *
 * Why: lifted out of a page that had grown past 500 lines (request 363, 2026-12-23).
 *      It draws and tells the page; the page keeps the data and the saving.
 * Never: read or save anything by itself.
 */
'use client'

import styles from '../orders.module.css'
import SearchSelect from '@/components/options/SearchSelect'
import { amountWrong } from '@/lib/prices/prices'
import { type Line } from './AutoLine'
import type { Dispatch, SetStateAction } from 'react'

export function TypedLine({
  line,
  index,
  lines,
  setLines,
  boxValue,
  choices,
  pick,
  change,
}: {
  line: Line
  index: number
  lines: Line[]
  setLines: Dispatch<SetStateAction<Line[]>>
  boxValue: (line: Line) => string
  choices: { value: string; label: string }[]
  pick: (at: number, value: string) => void
  change: (at: number, part: Partial<Omit<Line, 'key'>>) => void
}) {
  return (
    <div key={line.key} className={styles.drug}>
      <div className={styles.drugTop}>
        <b>Line {index + 1}</b>
        {lines.length > 1 ? (
          <button
            type="button"
            className={`${styles.button} ${styles.small}`}
            onClick={() => setLines((all) => all.filter((_, at) => at !== index))}
          >
            Remove
          </button>
        ) : null}
      </div>
      <div className={styles.grid}>
        <div className={styles.wide}>
          <label className={styles.label} htmlFor={`bill-kind-${index}`}>
            What for
          </label>
          <SearchSelect
            id={`bill-kind-${index}`}
            value={boxValue(line)}
            options={choices}
            onChange={(value) => pick(index, value)}
            // Other: what was typed in the search becomes the name, or
            // the Name box waits for it.
            onOther={(typed) => {
              change(index, { kind: 'others', item: typed })
              if (!typed)
                window.setTimeout(() => document.getElementById(`bill-item-${index}`)?.focus(), 50)
            }}
          />
        </div>
        <div>
          <label className={styles.label} htmlFor={`bill-item-${index}`}>
            Name
          </label>
          <input
            id={`bill-item-${index}`}
            className={styles.input}
            maxLength={120}
            placeholder="e.g. Wound dressing"
            value={line.item}
            onChange={(event) => change(index, { item: event.target.value })}
          />
        </div>
        <div>
          <label className={styles.label} htmlFor={`bill-amount-${index}`}>
            Amount ₦
          </label>
          <input
            id={`bill-amount-${index}`}
            className={styles.input}
            inputMode="decimal"
            placeholder="e.g. 5,000"
            aria-invalid={amountWrong(line.amount) ? 'true' : undefined}
            value={line.amount}
            onChange={(event) =>
              change(index, { amount: event.target.value.replace(/[^\d.,\s]/g, '') })
            }
          />
        </div>
      </div>
    </div>
  )
}
