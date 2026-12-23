/*
 * When the patient comes back.
 *
 * Why: lifted out of a page that had grown past 500 lines (request 363, 2026-12-23).
 *      It draws and tells the page; the page keeps the data and the saving.
 * Never: read or save anything by itself.
 */
'use client'

import styles from '../record.module.css'
import lineStyles from '../lines.module.css'
import chartStyles from '../chart.module.css'
import { COME_BACK, afterDays, comeBackWords } from './shared'
import type { Dispatch, SetStateAction } from 'react'

export function ComeBack({
  fullPage,
  parts,
  setParts,
}: {
  fullPage: boolean
  parts: Record<string, string>
  setParts: Dispatch<SetStateAction<Record<string, string>>>
}) {
  return (
    <div className={`${lineStyles.field} ${fullPage ? lineStyles.sheetRow : ''}`}>
      <span id="consult-come-back">Comes back</span>
      <div className={chartStyles.phrases} role="group" aria-labelledby="consult-come-back">
        {COME_BACK.map(([words, days]) => {
          const day = afterDays(days)
          return (
            <button
              key={words}
              type="button"
              className={chartStyles.phrase}
              aria-pressed={parts.comeBack === day}
              onClick={() => setParts({ ...parts, comeBack: parts.comeBack === day ? '' : day })}
            >
              {words}
            </button>
          )
        })}
        <input
          aria-label="Comes back on another date"
          className={lineStyles.input}
          type="date"
          min={afterDays(1)}
          max={afterDays(366)}
          value={parts.comeBack}
          onChange={(event) => setParts({ ...parts, comeBack: event.target.value })}
        />
      </div>
      {parts.comeBack ? (
        <p className={styles.muted}>
          Comes back {comeBackWords(parts.comeBack)}. The patient gets a reminder.
        </p>
      ) : null}
    </div>
  )
}
