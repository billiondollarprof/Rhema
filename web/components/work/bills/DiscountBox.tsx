/*
 * components/work/bills/DiscountBox.tsx: the discount on a bill already sent.
 *
 * Why: request 356 (2026-12-21); since request 365 whoever made the bill can
 * give it too, not only an admin. Typed in Naira; the share of the total shows
 * beside it. Save puts it on the bill, Remove puts the full amount back. Both
 * ask for the person's own PIN first (372, 2026-12-27).
 *
 * Never: decide who may. The card shows it to the right people, and the
 * database checks.
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import PinWindow from '@/components/confirm/PinWindow'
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
  // The discount to put on the bill (0 takes it off) while the PIN is asked.
  const [asking, setAsking] = useState<number | null>(null)
  const amount = Number(typed.replace(/[^0-9.]/g, '')) || 0
  const tooMuch = amount >= total
  const same = amount === bill.discount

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
      <div className={styles.entryButtons}>
        <button
          className={`${styles.button} ${styles.primary}`}
          disabled={tooMuch || same}
          onClick={() => setAsking(amount)}
        >
          Save discount
        </button>
        {bill.discount > 0 ? (
          <button className={styles.button} onClick={() => setAsking(0)}>
            Remove discount
          </button>
        ) : null}
      </div>
      {asking !== null ? (
        <PinWindow
          title={asking > 0 ? 'Give this discount?' : 'Remove the discount?'}
          why="The amount to pay changes at the Front Desk. Your name is kept on the change."
          action={asking > 0 ? 'Yes, give it' : 'Yes, remove it'}
          danger={false}
          run={(pin) => setDiscount(client, bill.id, asking, pin)}
          onDone={() => {
            if (asking === 0) setTyped('')
            setAsking(null)
            onDone()
          }}
          onCancel={() => setAsking(null)}
        >
          <div className={styles.cancelling}>
            <span>Discount</span>
            <b>{naira(asking)}</b>
            <span>To pay</span>
            <b>{naira(total - asking)}</b>
          </div>
        </PinWindow>
      ) : null}
    </div>
  )
}
