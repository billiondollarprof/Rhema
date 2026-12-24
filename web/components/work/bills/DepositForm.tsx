/*
 * components/work/bills/DepositForm.tsx: part of a bill, taken as a deposit.
 *
 * Why: Anthony, 2026-12-23 (request 365): "Any money paid that is not paid to
 * clear their bill is called deposit." The deposit comes off what is left.
 *
 * Never: take the whole amount here (that is Take payment), or more.
 */
'use client'

import { useState } from 'react'
import styles from '../work.module.css'
import PaidBy from './PaidBy'
import { naira, type PaymentMode } from '@/lib/lab/lab'
import { amountWrong, readAmount } from '@/lib/prices/prices'

export default function DepositForm({
  formId,
  left,
  save,
  onCancel,
}: {
  formId: string
  // What is left to pay now, read from the database.
  left: number
  // Answers the words to show when it did not save, or null.
  save: (amount: number, mode: PaymentMode) => Promise<string | null>
  onCancel: () => void
}) {
  const [typed, setTyped] = useState('')
  const [mode, setMode] = useState<PaymentMode>('cash')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const amount = readAmount(typed)
  const tooMuch = amount !== null && amount >= left
  // Pick, never type: half of it, and the usual round amounts below it.
  const picks = [...new Set([5000, 10000, 20000, 50000, 100000, Math.round(left / 2)])]
    .filter((one) => one > 0 && one < left)
    .sort((a, b) => a - b)

  async function record() {
    if (amount === null || tooMuch) return
    setBusy(true)
    setError(null)
    const problem = await save(amount, mode)
    setBusy(false)
    if (problem) setError(problem)
  }

  return (
    <div className={styles.payForm}>
      <div className={styles.priceLine}>
        <label htmlFor={`${formId}-deposit`}>Deposit</label>
        <div className={styles.quickAmounts} role="group" aria-label="Usual amounts">
          {picks.map((one) => (
            <button
              key={one}
              type="button"
              aria-pressed={amount === one}
              onClick={() => setTyped(String(one))}
            >
              {naira(one)}
            </button>
          ))}
        </div>
        <div className={styles.money}>
          <span aria-hidden="true">₦</span>
          <input
            id={`${formId}-deposit`}
            inputMode="decimal"
            placeholder="e.g. 10,000"
            aria-invalid={amountWrong(typed) || tooMuch ? 'true' : undefined}
            value={typed}
            onChange={(event) => setTyped(event.target.value.replace(/[^\d.,\s]/g, ''))}
          />
        </div>
      </div>
      <div className={styles.total}>
        <span>Left after this</span>
        <b>{naira(amount !== null && !tooMuch ? left - amount : left)}</b>
      </div>
      <PaidBy mode={mode} onPick={setMode} />
      {amountWrong(typed) ? (
        <p className={styles.error}>Type the deposit in naira, like 10,000.</p>
      ) : null}
      {tooMuch ? (
        <p className={styles.error}>
          {amount === left
            ? 'That pays all of it. Cancel, then tap Take payment.'
            : `Only ${naira(left)} is left to pay.`}
        </p>
      ) : null}
      {error ? <p className={styles.error}>{error}</p> : null}
      <div className={styles.entryButtons}>
        <button className={styles.button} onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        <button
          className={`${styles.button} ${styles.primary}`}
          onClick={() => void record()}
          disabled={busy || amount === null || tooMuch}
        >
          {busy ? 'Saving…' : 'Record deposit'}
        </button>
      </div>
    </div>
  )
}
