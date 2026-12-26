/*
 * components/orders/bill/PaidMark.tsx: a small green "Paid" beneath an item
 * already paid for, on the bill screen.
 *
 * Why: Anthony, 2026-12-26 (request 370): "beneath every item that was paid
 * for, there should be... a little green copy that says paid."
 *
 * Never: say Paid when only part of it is.
 */
import styles from '../orders.module.css'
import { naira } from '@/lib/lab/lab'

export default function PaidMark({
  amount,
  left,
}: {
  amount: number | null
  // What is still to pay on it.
  left: number | null
}) {
  if (left === 0) return <small className={styles.paidMark}>Paid</small>
  if (amount !== null && left !== null && left < amount)
    return (
      <small className={styles.muted}>
        {naira(amount - left)} paid, {naira(left)} not paid
      </small>
    )
  return <small className={styles.muted}>Not paid</small>
}
