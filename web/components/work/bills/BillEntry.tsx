/*
 * components/work/bills/BillEntry.tsx: one bill in the list, with what each
 * person may do on it.
 *
 *   Front Desk, Admin role   Take payment, Take deposit
 *   whoever made it, admin   Edit bill, and its discount, until it is paid
 *   whoever made it          Cancel bill
 *   everybody                Print bill
 *
 * Why: moved out of BillsCard.tsx (request 365, 2026-12-23), where the Front
 * Desk stopped choosing the amounts.
 *
 * Never: record money at an amount that changed while the form was open. The
 * database compares it while it holds the bill.
 */
'use client'

import Link from 'next/link'
import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import styles from '../work.module.css'
import BillPayForm from './BillPayForm'
import DepositForm from './DepositForm'
import DiscountBox from './DiscountBox'
import PinWindow from '@/components/confirm/PinWindow'
import PrintBill, { type StayPaper } from '@/components/bills/PrintBill'
import StayPill from '@/components/stay/StayPill'
import { waitedSince } from '@/lib/patients/age'
import { naira, type PaymentMode } from '@/lib/lab/lab'
import {
  ALREADY_PAID,
  AMOUNT_CHANGED,
  CANCELLED,
  billDue,
  billLeft,
  billToPay,
  billTotal,
  discountPercent,
  loadStatement,
  payBill,
  takeDeposit,
  voidBill,
  type Bill,
  type Statement,
} from '@/lib/bills/bills'

const NOT_READ = 'The amount could not be read. Check the internet and try again.'

// What the amounts in an open form were worked out from. When it changes, the
// form closes.
const amountsOf = (bill: Bill) => `${billTotal(bill)}/${bill.discount}/${bill.deposited}`

export default function BillEntry({
  client,
  bill,
  onHome,
  canPay,
  seesStay,
  mine,
  canChange,
  onDone,
  onPaying,
  onUnsure,
  onClosed,
  onPaid,
}: {
  client: SupabaseClient
  bill: Bill
  onHome: boolean
  canPay: boolean
  // May read what the stay cost and paid, as the database decides it.
  seesStay: boolean
  mine: boolean
  // An admin, or who made it while they still prepare bills (request 365).
  canChange: boolean
  // Loads the bills again, and is finished when the new ones show.
  onDone: () => Promise<unknown>
  // Told when a payment form opens and closes.
  onPaying: (open: boolean) => void
  // Told when a payment was sent and no clear answer came back.
  onUnsure: () => void
  onClosed: (why: string) => void
  onPaid: (patientId: number) => void
}) {
  // ===== 1. The open form: a payment or a deposit =====
  const [form, setForm] = useState<{
    kind: 'pay' | 'deposit'
    left: number
    stay: Statement | null
    amounts: string
  } | null>(null)
  const [reading, setReading] = useState(false)
  const [asking, setAsking] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const open = bill.status === 'awaiting_payment'
  // Somebody changed the bill, or took a deposit, while the form was open.
  const changed = form !== null && form.amounts !== amountsOf(bill)
  const showing = open && form && !changed ? form : null

  // Reads what is left first, and for a patient who is in, the stay.
  async function openForm(kind: 'pay' | 'deposit') {
    setProblem(null)
    setReading(true)
    const [left, stay] = await Promise.all([
      billToPay(client, bill.id),
      bill.admission_id ? loadStatement(client, bill.patient_id) : Promise.resolve(null),
    ])
    setReading(false)
    if (left === null || (bill.admission_id && !stay)) {
      setProblem(NOT_READ)
      return
    }
    onPaying(true)
    setForm({
      kind,
      left,
      stay: stay?.admitted && stay.admission_id === bill.admission_id ? stay : null,
      amounts: amountsOf(bill),
    })
  }
  function closeForm() {
    onPaying(false)
    setForm(null)
  }

  // What an answer other than "saved" means for the form.
  async function after(answer: string) {
    if (answer === AMOUNT_CHANGED || answer === ALREADY_PAID || answer === CANCELLED) {
      closeForm()
      if (answer === AMOUNT_CHANGED) setProblem(answer)
      else onClosed(answer)
      await onDone()
    } else onUnsure()
  }

  // From here these two say what happened, not the list.
  async function pay(mode: PaymentMode) {
    onPaying(false)
    const answer = await payBill(client, bill.id, mode, form?.left ?? 0)
    if (answer) await after(answer)
    return answer
  }
  async function deposit(amount: number, mode: PaymentMode) {
    onPaying(false)
    const answer = await takeDeposit(client, bill.id, amount, mode)
    if (answer) await after(answer)
    else {
      closeForm()
      onPaid(bill.patient_id)
    }
    return answer
  }

  // ===== 2. The stay's amounts for the printed bill =====
  // Read when Print is tapped. A stay that has ended has no balance to show.
  async function readStay(): Promise<StayPaper | null | undefined> {
    const found = await loadStatement(client, bill.patient_id)
    if (!found) return undefined
    if (!found.admitted || found.admission_id !== bill.admission_id) return null
    return {
      paid: Number(found.paid ?? 0),
      otherBills: Number(found.billed ?? 0) - billDue(bill),
      balance: Number(found.balance ?? 0),
    }
  }
  // Only while the bill is unpaid (after that, the receipt shows the money),
  // and only for the people the database lets read the stay's bill.
  const showsStay = open && Boolean(bill.admission_id) && seesStay

  // ===== 3. What the amount to pay is made of =====
  function rows(stay: Statement | null, left: number) {
    const all = bill.lines.map((line) => ({ words: line.item, amount: naira(line.amount) }))
    if (bill.discount > 0) {
      all.push({ words: 'Total', amount: naira(billTotal(bill)) })
      all.push({ words: 'Discount', amount: `- ${naira(bill.discount)}` })
    }
    // Other bills of the stay, then what was already paid.
    const billed = stay ? Number(stay.billed ?? 0) : billDue(bill)
    if (billed > billDue(bill))
      all.push({ words: 'Other bills in this stay', amount: naira(billed - billDue(bill)) })
    // Gone home: the rest of the stay's balance is asked for with this bill.
    if (!stay && left > billed)
      all.push({ words: 'Left on other bills in this stay', amount: naira(left - billed) })
    if (stay || billed > left)
      all.push({
        words: stay ? 'Paid since admission' : 'Already paid',
        amount: `- ${naira(stay ? Number(stay.paid ?? 0) : billed - left)}`,
      })
    return all
  }

  const editor = bill.edits[0]
  return (
    <div className={styles.entry}>
      <div className={styles.entryTop}>
        <div>
          {onHome ? (
            <>
              <b>{bill.patient?.full_name ?? 'Patient'}</b>
              <StayPill client={client} patientId={bill.patient_id} />
              <small>{bill.patient?.patient_number}</small>
            </>
          ) : (
            <b>{naira(billDue(bill))}</b>
          )}
          <small>
            {bill.lines.map((line) => `${line.item} ${naira(line.amount)}`).join(' · ')}
          </small>
          {bill.discount > 0 ? (
            <small>
              Total {naira(billTotal(bill))} · discount {naira(bill.discount)} (
              {discountPercent(bill.discount, billTotal(bill))}%) ·{' '}
              <b>To pay {naira(billDue(bill))}</b>
            </small>
          ) : onHome ? (
            <small>Total {naira(billTotal(bill))}</small>
          ) : null}
          {open && bill.deposited > 0 ? (
            <small>
              Deposit paid {naira(bill.deposited)}
              {bill.admission_id ? null : (
                <>
                  {' '}
                  · <b>Left {naira(billLeft(bill))}</b>
                </>
              )}
            </small>
          ) : null}
          <small>
            By {bill.maker?.full_name ?? 'staff'} · {waitedSince(bill.created_at)} ago
          </small>
          {editor ? (
            <small>
              Changed by {editor.editor?.full_name ?? 'staff'} · {waitedSince(editor.edited_at)} ago
            </small>
          ) : null}
          {bill.note ? <small className={styles.note}>Note: {bill.note}</small> : null}
        </div>
      </div>

      <div className={styles.entryButtons}>
        {open ? <span className={styles.waitingPay}>Not paid yet</span> : <span>Paid</span>}
        {open && canPay && !showing ? (
          <>
            <button
              className={`${styles.button} ${styles.primary}`}
              disabled={reading}
              onClick={() => void openForm('pay')}
            >
              Take payment
            </button>
            <button
              className={styles.button}
              disabled={reading}
              onClick={() => void openForm('deposit')}
            >
              Take deposit
            </button>
          </>
        ) : null}
        <PrintBill
          className={styles.button}
          paper={{
            patientName: bill.patient?.full_name ?? 'Patient',
            patientNumber: bill.patient?.patient_number,
            lines: bill.lines.map((line) => ({ item: line.item, amount: line.amount })),
            discount: bill.discount,
            // A stay's deposits are in its balance (readStay). One taken after
            // the patient went home is on the bill itself, and can be for more
            // than this one bill of the stay.
            deposited: open ? Math.min(bill.deposited, billDue(bill)) : 0,
            billNo: bill.id,
            at: bill.created_at,
          }}
          readStay={showsStay ? readStay : undefined}
        />
        {open && canChange ? (
          <Link className={styles.button} href={`/bills/edit/?b=${bill.id}`}>
            Edit bill
          </Link>
        ) : null}
        {open && mine && !asking ? (
          <button className={styles.button} onClick={() => setAsking(true)}>
            Cancel bill
          </button>
        ) : null}
      </div>

      {open && canChange ? <DiscountBox client={client} bill={bill} onDone={onDone} /> : null}

      {/* Cancel asks once, in a floating window with the PIN (request 334), so a slip of the finger changes nothing. */}
      {asking ? (
        <PinWindow
          title="Cancel this bill?"
          why="It is marked cancelled and can no longer be paid. It stays on record, with your name."
          action="Yes, cancel it"
          danger
          keepWords="Keep it"
          run={(pin) => voidBill(client, bill.id, pin)}
          onDone={() => {
            setAsking(false)
            void onDone()
          }}
          onCancel={() => setAsking(false)}
        />
      ) : null}

      {problem ? <p className={styles.muted}>{problem}</p> : null}
      {open && changed ? (
        <p className={styles.muted} role="alert">
          {AMOUNT_CHANGED}
        </p>
      ) : null}

      {/* ----- The open form ----- */}
      {showing && showing.left <= 0 ? (
        <p className={styles.muted}>The deposits already cover this bill. Nothing to take.</p>
      ) : null}
      {showing?.kind === 'pay' && showing.left > 0 ? (
        <BillPayForm
          rows={rows(showing.stay, showing.left)}
          left={showing.left}
          save={pay}
          onCancel={closeForm}
          onDone={() => {
            closeForm()
            onPaid(bill.patient_id)
          }}
        />
      ) : null}
      {showing?.kind === 'deposit' && showing.left > 0 ? (
        <DepositForm
          formId={`bill-${bill.id}`}
          left={showing.left}
          save={deposit}
          onCancel={closeForm}
        />
      ) : null}
    </div>
  )
}
