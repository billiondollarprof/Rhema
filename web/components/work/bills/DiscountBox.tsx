/*
 * components/work/bills/DiscountBox.tsx: the discount on a bill already sent.
 *
 * Why: request 356 (2026-12-21); since request 365 whoever made the bill can
 * give it too, not only an admin. Typed in Naira; the share of the total shows
 * beside it. Save puts it on the bill, Remove puts the full amount back.
 *
 * Never: decide who may. The card shows it to the right people, and the
 * database checks.
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import styles from '../work.module.css'
import { naira } from '@/lib/lab/lab'
import { billTotal, discountPercent, setDiscount, type Bill } from '@/lib/bills/bills'

export default function DiscountBox({
  client,
  bill,
  onDone,
}: {
  client: SupabaseClient
  bill: Bill
  onDone: () => void
}) {
  const total = billTotal(bill)
  const [typed, setTyped] = useState(bill.discount > 0 ? String(bill.discount) : '')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const amount = Number(typed.replace(/[^0-9.]/g, '')) || 0
  const tooMuch = amount >= total
  const same = amount === bill.discount

  async function save(value: number) {
    setBusy(true)
    setProblem(null)
    const answer = await setDiscount(client, bill.id, value)
    setBusy(false)
    if (answer) {
      setProblem(answer)
      return
    }
    if (value === 0) setTyped('')
    onDone()
  }

  return (
    <div className={styles.discountBox}>
      <label htmlFor={`discount-${bill.id}`}>Discount (₦)</label>
      <input
        id={`discount-${bill.id}`}
        className={styles.discountInput}
        inputMode="decimal"
        value={typed}
        placeholder="0"
        onChange={(event) => setTyped(event.target.value)}
      />
      <span className={styles.muted}>
        {amount > 0 && !tooMuch
          ? `${discountPercent(amount, total)}% of ${naira(total)}. To pay ${naira(total - amount)}`
          : `Total ${naira(total)}`}
      </span>
      {tooMuch ? (
        <small className={styles.muted}>The discount must be less than the total.</small>
      ) : null}
      {problem ? <small className={styles.muted}>{problem}</small> : null}
      <div className={styles.entryButtons}>
        <button
          className={`${styles.button} ${styles.primary}`}
          disabled={busy || tooMuch || same}
          onClick={() => void save(amount)}
        >
          Save discount
        </button>
        {bill.discount > 0 ? (
          <button className={styles.button} disabled={busy} onClick={() => void save(0)}>
            Remove discount
          </button>
        ) : null}
      </div>
    </div>
  )
}
