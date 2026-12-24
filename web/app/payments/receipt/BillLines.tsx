/*
 * app/payments/receipt/BillLines.tsx: what a bill's receipt lists.
 *
 * Why: Anthony, 2026-12-23 (request 365): "You should just show the things
 * once and the total and the discount." Each line once, the total, the
 * discount when there is one, the total paid, and for a patient on admission
 * the balance.
 *
 * Never: let the amounts fail to add up. When this payment is not the bill's
 * own amount, a line says why: a deposit paid before, or the stay's other
 * bills.
 */
import paper from '@/components/bills/paper.module.css'
import {
  balanceWords,
  billDue,
  billTotal,
  discountPercent,
  type Bill,
  type Statement,
} from '@/lib/bills/bills'
import { naira } from '@/lib/lab/lab'

export default function BillLines({
  bill,
  paid,
  statement,
}: {
  bill: Bill
  // What this payment was.
  paid: number
  // The stay, for a patient still on admission.
  statement: Statement | null
}) {
  const due = billDue(bill)
  const others = statement ? Number(statement.billed ?? 0) - due : Math.max(paid - due, 0)
  // Paid before this payment.
  const before = statement ? Number(statement.paid ?? 0) - paid : Math.max(due - paid, 0)
  return (
    <table className={paper.lines}>
      <thead>
        <tr>
          <th>Service</th>
          <th>Amount</th>
        </tr>
      </thead>
      <tbody>
        {bill.lines.map((line) => (
          <tr key={line.id}>
            <td>{line.item}</td>
            <td>{naira(line.amount)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <td>Total</td>
          <td>{naira(billTotal(bill))}</td>
        </tr>
        {bill.discount > 0 ? (
          <tr>
            <td>Discount ({discountPercent(bill.discount, billTotal(bill))}%)</td>
            <td>- {naira(bill.discount)}</td>
          </tr>
        ) : null}
        {others > 0 ? (
          <tr>
            <td>{statement ? 'Other bills in this stay' : 'Left on other bills in this stay'}</td>
            <td>{naira(others)}</td>
          </tr>
        ) : null}
        {before > 0 ? (
          <tr>
            <td>Paid before</td>
            <td>- {naira(before)}</td>
          </tr>
        ) : null}
        <tr className={paper.due}>
          <td>Total paid</td>
          <td>{naira(paid)}</td>
        </tr>
        {statement ? (
          <tr>
            <td>Balance</td>
            <td>{balanceWords(Number(statement.balance ?? 0), naira)}</td>
          </tr>
        ) : null}
      </tfoot>
    </table>
  )
}
