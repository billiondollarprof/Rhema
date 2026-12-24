/*
 * components/work/bills/BillPayForm.tsx: the Front Desk takes a bill's money.
 *
 * Why: Anthony, 2026-12-23 (request 365): "Front desk can edit the doctor's
 * bill. It shouldn't be." So the amounts are shown, not typed: each line, the
 * total, the discount, what was paid, and what is left. The Front Desk picks
 * how it was paid and records it.
 *
 * Never: let an amount be typed here. Part of a bill is a deposit
 * (DepositForm.tsx).
 */
'use client'

import { useState } from 'react'
import styles from '../work.module.css'
import PaidBy from './PaidBy'
import { naira, type PaymentMode } from '@/lib/lab/lab'

export default function BillPayForm({
  rows,
  left,
  save,
  onCancel,
  onDone,
}: {
  // What the amount is made of, in order.
  rows: { words: string; amount: string }[]
  // What is left to pay now, read from the database.
  left: number
  // Answers the words to show when it did not save, or null.
  save: (mode: PaymentMode) => Promise<string | null>
  onCancel: () => void
  onDone: () => void
}) {
  const [mode, setMode] = useState<PaymentMode>('cash')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function record() {
    setBusy(true)
    setError(null)
    const problem = await save(mode)
    setBusy(false)
    if (problem) setError(problem)
    else onDone()
  }

  return (
    <div className={styles.payForm}>
      <dl className={styles.billRows}>
        {rows.map((row, at) => (
          <div key={at}>
            <dt>{row.words}</dt>
            <dd>{row.amount}</dd>
          </div>
        ))}
      </dl>
      <div className={styles.total}>
        <span>To pay</span>
        <b>{naira(left)}</b>
      </div>
      <PaidBy mode={mode} onPick={setMode} />
      {error ? <p className={styles.error}>{error}</p> : null}
      <div className={styles.entryButtons}>
        <button className={styles.button} onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        <button
          className={`${styles.button} ${styles.primary}`}
          onClick={() => void record()}
          disabled={busy}
        >
          {busy ? 'Saving…' : `Record payment · ${naira(left)}`}
        </button>
      </div>
    </div>
  )
}
