/*
 * components/orders/bill/BillSums.tsx: the total, what is already paid and the
 * balance to pay, on the bill being prepared and on its preview.
 *
 * Why: Anthony, 2026-12-26 (request 370): "the total amount and balance to
 * pay. That way the doctor can't make mistake on the total bill." When nothing
 * is paid the two are the same, and both still show.
 *
 * Never: work out what was paid here. It comes from the database.
 */
import styles from '../orders.module.css'
import { balanceWords, discountPercent } from '@/lib/bills/bills'
import { naira } from '@/lib/lab/lab'

// What came before this bill, and what is paid of everything.
export type Before = { words: string; total: number; paid: number }

export default function BillSums({
  total,
  discount,
  before,
}: {
  // This bill, before its discount.
  total: number
  discount: number
  before: Before
}) {
  // Nothing typed yet: only what came before.
  const both = total > 0 && before.total > 0
  const row = (words: string, amount: string, strong = false) => (
    <p className={`${styles.sumRow} ${strong ? styles.sumLast : ''}`}>
      <span>{words}</span>
      <b>{amount}</b>
    </p>
  )
  return (
    <div className={styles.sums} role="group" aria-label="The amounts">
      {both ? row('This bill', naira(total)) : null}
      {both ? row(before.words, naira(before.total)) : null}
      {row('Total', naira(total + before.total))}
      {discount > 0
        ? row(`Discount (${discountPercent(discount, total)}%)`, `- ${naira(discount)}`)
        : null}
      {row('Already paid', naira(before.paid))}
      {row(
        'Balance to pay',
        balanceWords(total + before.total - discount - before.paid, naira),
        true,
      )}
    </div>
  )
}
