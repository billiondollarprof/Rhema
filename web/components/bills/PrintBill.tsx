/*
 * components/bills/PrintBill.tsx: the Print bill button, and the paper it prints
 * (request 355, 2026-12-21).
 *
 * Why: the director and Anthony, 2026-12-21: "when you give people a bill,
 * they don't want to see the total amount, they want to see how the amount
 * added up to the total... You can print the bill receipt, then the payment
 * receipt is different." The bill is the breakdown: every line, any discount,
 * and what is left to pay. The payment receipt (app/payments/receipt) shows
 * what was paid. Each is printed on its own, as often as needed, and it is the
 * Front Desk's choice which one to give the patient.
 *
 * How: the paper is built off screen, inside the page's body, and only it
 * prints (the print rules are in globals.css, under "printing-bill"). It names
 * the lines as they are on the bill ("Medicines given", "Laboratory tests"),
 * never each medicine or test (decided with the receipt, request 245).
 *
 * Never: show a price that is not on the bill, or call the bill a receipt.
 */
'use client'

import { useState } from 'react'
import { createPortal } from 'react-dom'
import Logo from '@/components/brand/Logo'
import { BRAND } from '@/lib/brand/brand'
import { discountPercent } from '@/lib/bills/bills'
import { naira } from '@/lib/lab/lab'
import { HOSPITAL_TIME_ZONE } from '@/lib/time/zone'
import styles from './printbill.module.css'

// ===== 1. What is printed =====
export type BillPaper = {
  patientName: string
  patientNumber?: string | null
  lines: { item: string; amount: number }[]
  discount: number
  // The bill's own number when it has been sent; a preview has none.
  billNo?: number | null
  // ISO time of the bill; today when it is still a preview.
  at?: string | null
  preview?: boolean
}

const when = (iso?: string | null) =>
  (iso ? new Date(iso) : new Date()).toLocaleString('en-GB', {
    timeZone: HOSPITAL_TIME_ZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

// ===== 2. The button, and the paper behind it =====
export default function PrintBill({
  paper,
  label = 'Print bill',
  className,
}: {
  paper: BillPaper
  label?: string
  className?: string
}) {
  // The paper only exists once somebody asks, so a list of bills stays light.
  const [asked, setAsked] = useState(false)

  const total = paper.lines.reduce((sum, line) => sum + line.amount, 0)
  const percent = discountPercent(paper.discount, total)

  function print() {
    setAsked(true)
    const title = document.title
    document.title = `${paper.patientName} bill${paper.billNo ? ` ${paper.billNo}` : ''}`
    document.body.classList.add('printing-bill')
    const done = () => {
      document.body.classList.remove('printing-bill')
      document.title = title
      window.removeEventListener('afterprint', done)
    }
    window.addEventListener('afterprint', done)
    // A moment for the paper to be drawn before the print window opens.
    window.setTimeout(() => window.print(), 80)
  }

  return (
    <>
      <button type="button" className={className} onClick={print}>
        {label}
      </button>
      {asked
        ? createPortal(
            <div className={`bill-sheet ${styles.sheet}`} aria-hidden="true">
              <header className={styles.letterhead}>
                <Logo size={56} />
                <div>
                  <h1>{BRAND.name.toUpperCase()}</h1>
                  {BRAND.address ? <p>{BRAND.address}</p> : null}
                </div>
              </header>
              <div className={styles.redLine} />
              <div className={styles.titleRow}>
                <h2>Bill</h2>
                {paper.billNo ? (
                  <span>
                    Bill no. <b>{paper.billNo}</b>
                  </span>
                ) : null}
              </div>
              <dl className={styles.facts}>
                <div>
                  <dt>Patient</dt>
                  <dd>{paper.patientName}</dd>
                </div>
                {paper.patientNumber ? (
                  <div>
                    <dt>Patient number</dt>
                    <dd>{paper.patientNumber}</dd>
                  </div>
                ) : null}
                <div>
                  <dt>Date</dt>
                  <dd>{when(paper.at)}</dd>
                </div>
              </dl>
              <table className={styles.lines}>
                <thead>
                  <tr>
                    <th>Service</th>
                    <th>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {paper.lines.map((line, index) => (
                    <tr key={`${line.item}-${index}`}>
                      <td>{line.item}</td>
                      <td>{naira(line.amount)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td>Total</td>
                    <td>{naira(total)}</td>
                  </tr>
                  {paper.discount > 0 ? (
                    <>
                      <tr>
                        <td>Discount ({percent}%)</td>
                        <td>- {naira(paper.discount)}</td>
                      </tr>
                      <tr className={styles.due}>
                        <td>To pay</td>
                        <td>{naira(total - paper.discount)}</td>
                      </tr>
                    </>
                  ) : null}
                </tfoot>
              </table>
              <p className={styles.note}>This is the bill. The receipt shows what was paid.</p>
            </div>,
            document.body,
          )
        : null}
    </>
  )
}
