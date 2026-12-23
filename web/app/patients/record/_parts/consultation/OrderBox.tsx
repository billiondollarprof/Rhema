/*
 * One order box of the consultation: a title and what goes in it.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: call the database.
 */
'use client'

import { useState } from 'react'
import styles from '../record.module.css'
import lineStyles from '../lines.module.css'
import chartStyles from '../chart.module.css'
import consultStyles from '../consultation/consultation.module.css'

// ===== 7. A box that opens Prescription or Request lab in place =====
// Closed: a title, one line saying what it does, and the button. Open: the
// form. "Done" after sending closes it, ready for another.
export function OrderBox({
  title,
  explain,
  openLabel,
  render,
}: {
  title: string
  explain: string
  openLabel: string
  render: (close: () => void) => React.ReactNode
}) {
  const [open, setOpen] = useState(false)
  return (
    <div className={consultStyles.medicinesCard}>
      <div className={consultStyles.medicinesHead}>
        <div className={chartStyles.chartIntro}>
          <b>{title}</b>
          <p className={styles.muted}>{explain}</p>
        </div>
        <button
          type="button"
          className={lineStyles.small}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? 'Close' : `+ ${openLabel}`}
        </button>
      </div>
      {open ? <div className={consultStyles.orderForm}>{render(() => setOpen(false))}</div> : null}
    </div>
  )
}
