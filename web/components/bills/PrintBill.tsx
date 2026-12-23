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
 * A patient on admission: the paper ends as the preview on the screen does,
 * with what was paid since admission and the balance (Anthony, 2026-12-22:
 * "the screenshot he used to send is what he wants to be able to print").
 *
 * Never: show a price that is not on the bill, or call the bill a receipt.
 * Never: print a stay's bill without its balance when the stay could not be
 * read. It says so instead.
 * Never: leave a paper on the page. Two papers there print together, and the
 * second patient would be handed the first patient's bill (found 2026-12-23).
 * Never: take the paper away at "afterprint". See print() below.
 */
'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Logo from '@/components/brand/Logo'
import { BRAND } from '@/lib/brand/brand'
import { balanceWords, discountPercent } from '@/lib/bills/bills'
import { naira } from '@/lib/lab/lab'
import { HOSPITAL_TIME_ZONE } from '@/lib/time/zone'
import styles from './printbill.module.css'

// ===== 1. What is printed =====
// A patient on admission: what was paid, the other bills, and what is left.
export type StayPaper = { paid: number; otherBills: number; balance: number }

export type BillPaper = {
  patientName: string
  patientNumber?: string | null
  lines: { item: string; amount: number }[]
  discount: number
  // The bill's own number when it has been sent; a preview has none.
  billNo?: number | null
  // ISO time of the bill; today when it is still a preview.
  at?: string | null
  stay?: StayPaper | null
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
// Takes the last paper off the page. Kept here, outside the button, because
// each bill has its own button and only one paper may exist among them all.
let removeLastPaper: (() => void) | null = null

// Waits for the logo on the paper, a second at most: a bill without its logo
// is better than a bill that never prints.
async function logoDrawn() {
  const logo = document.querySelector<HTMLImageElement>('.bill-sheet img')
  if (!logo) return
  await Promise.race([
    logo.decode().catch(() => {}),
    new Promise((late) => window.setTimeout(late, 1000)),
  ])
}

export default function PrintBill({
  paper,
  readStay,
  label = 'Print bill',
  className,
}: {
  paper: BillPaper
  // For a bill of a stay whose balance is not on the screen: read it when
  // Print is tapped. Undefined: it could not be read.
  readStay?: () => Promise<StayPaper | null | undefined>
  label?: string
  className?: string
}) {
  // The paper only exists once somebody asks, so a list of bills stays light.
  const [asked, setAsked] = useState(false)
  const [readNow, setReadNow] = useState<StayPaper | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState(false)
  const stay = paper.stay ?? readNow

  // The bill left the page (paid, or another screen opened): take its paper
  // off too, or the next thing printed would come out blank.
  const mine = useRef<(() => void) | null>(null)
  const gone = useRef(false)
  useEffect(() => {
    gone.current = false
    return () => {
      gone.current = true
      if (mine.current && mine.current === removeLastPaper) mine.current()
    }
  }, [])

  const total = paper.lines.reduce((sum, line) => sum + line.amount, 0)
  const percent = discountPercent(paper.discount, total)

  async function print() {
    setProblem(false)
    if (readStay) {
      setBusy(true)
      const found = await readStay()
      // Another screen was opened while the balance was read: print nothing.
      if (gone.current) return
      setBusy(false)
      if (found === undefined) {
        setProblem(true)
        return
      }
      setReadNow(found)
    }
    // First the paper of any bill printed before this one, in case that phone
    // never said its printing had ended.
    removeLastPaper?.()
    setAsked(true)
    const title = document.title
    document.title = `${paper.patientName} bill${paper.billNo ? ` ${paper.billNo}` : ''}`
    document.body.classList.add('printing-bill')
    let over = false
    const done = () => {
      over = true
      document.body.classList.remove('printing-bill')
      document.title = title
      window.removeEventListener('pointerdown', done, true)
      window.removeEventListener('keydown', done, true)
      window.removeEventListener('click', done, true)
      setAsked(false)
      removeLastPaper = null
    }
    removeLastPaper = done
    mine.current = done
    // A moment for the paper to be drawn, then its logo, then the print window.
    await new Promise((ready) => window.setTimeout(ready, 80))
    await logoDrawn()
    // Tapped twice, or another screen opened, while waiting.
    if (over) return
    window.print()
    // The paper goes at the next touch or key in the app, never at the
    // browser's "afterprint": an iPhone or iPad says that while its print
    // window is still open, and the bill would come out blank (request 364).
    window.addEventListener('pointerdown', done, true)
    window.addEventListener('keydown', done, true)
    // A screen reader presses a button with a click and no touch.
    window.addEventListener('click', done, true)
  }

  return (
    <>
      <button type="button" className={className} disabled={busy} onClick={() => void print()}>
        {busy ? 'Opening…' : label}
      </button>
      {problem ? (
        <span role="alert">The balance could not be read. Check the internet and try again.</span>
      ) : null}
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
                  {stay ? (
                    <>
                      {stay.otherBills > 0 ? (
                        <tr>
                          <td>Other bills in this stay</td>
                          <td>{naira(stay.otherBills)}</td>
                        </tr>
                      ) : null}
                      <tr>
                        <td>Paid since admission</td>
                        <td>{naira(stay.paid)}</td>
                      </tr>
                      <tr className={styles.due}>
                        <td>Balance</td>
                        <td>{balanceWords(stay.balance, naira)}</td>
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
