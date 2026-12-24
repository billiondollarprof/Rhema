/*
 * components/work/bills/PaidBy.tsx: Cash, POS or Transfer.
 *
 * Why: the payment and the deposit on a bill both ask it (request 365).
 * Never: save anything. It only tells the form what was picked.
 */
'use client'

import styles from '../work.module.css'
import { PAYMENT_MODES, type PaymentMode } from '@/lib/lab/lab'

export default function PaidBy({
  mode,
  onPick,
}: {
  mode: PaymentMode
  onPick: (mode: PaymentMode) => void
}) {
  return (
    <>
      <span className={styles.fieldLabel}>Paid by</span>
      <div className={styles.segments} role="group" aria-label="Paid by">
        {PAYMENT_MODES.map(([value, words]) => (
          <button
            key={value}
            type="button"
            aria-pressed={mode === value}
            onClick={() => onPick(value)}
          >
            {words}
          </button>
        ))}
      </div>
    </>
  )
}
