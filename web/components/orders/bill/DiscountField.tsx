/*
 * components/orders/bill/DiscountField.tsx: the discount, while a bill is
 * being prepared or edited.
 *
 * Why: Anthony, 2026-12-23 (request 365): "How does the doctor add a discount
 * to the payment?... Anyone who prepares bill can put discounts." In naira,
 * with its share of the total beside it; the usual shares are one tap.
 *
 * Never: let the discount reach the total. The database refuses it too.
 */
'use client'

import styles from '../orders.module.css'
import { discountPercent } from '@/lib/bills/bills'
import { naira } from '@/lib/lab/lab'
import { amountWrong, readAmount } from '@/lib/prices/prices'

const SHARES = [5, 10, 15, 20]

// The discount typed, in naira; an empty box is no discount.
export const discountOf = (typed: string) => readAmount(typed) ?? 0

// The words to show when it cannot be used, or null.
export function discountProblem(typed: string, total: number): string | null {
  if (typed.trim() && Number(typed.replace(/[,\s]/g, '')) !== 0 && amountWrong(typed))
    return 'Type the discount in naira, like 2,000.'
  if (discountOf(typed) > 0 && discountOf(typed) >= total)
    return 'The discount must be less than the total.'
  return null
}

export default function DiscountField({
  total,
  typed,
  onType,
  disabled = false,
  balanceShown = false,
}: {
  total: number
  typed: string
  onType: (typed: string) => void
  // While the bill is being sent.
  disabled?: boolean
  // The balance to pay already shows on the screen (request 370).
  balanceShown?: boolean
}) {
  const amount = discountOf(typed)
  const problem = discountProblem(typed, total)
  return (
    <div className={styles.discount}>
      <label className={styles.label} htmlFor="bill-discount">
        Discount ₦ (optional)
      </label>
      <div className={styles.buttons} role="group" aria-label="Usual discounts">
        {SHARES.map((share) => {
          const worth = Math.round((total * share) / 100)
          return (
            <button
              key={share}
              type="button"
              className={`${styles.button} ${styles.small}`}
              aria-pressed={amount > 0 && amount === worth}
              disabled={disabled || worth <= 0}
              // A second tap on the same share takes it off.
              onClick={() => onType(amount === worth ? '' : String(worth))}
            >
              {share}%
            </button>
          )
        })}
      </div>
      <input
        id="bill-discount"
        className={styles.input}
        inputMode="decimal"
        placeholder="No discount"
        disabled={disabled}
        aria-invalid={problem ? 'true' : undefined}
        value={typed}
        onChange={(event) => onType(event.target.value.replace(/[^\d.,\s]/g, ''))}
      />
      {problem ? <p className={styles.error}>{problem}</p> : null}
      {amount > 0 && !problem ? (
        <p className={styles.total}>
          Discount {naira(amount)} ({discountPercent(amount, total)}%)
          {balanceShown ? null : (
            <>
              {' '}
              · To pay <b>{naira(total - amount)}</b>
            </>
          )}
        </p>
      ) : null}
    </div>
  )
}
