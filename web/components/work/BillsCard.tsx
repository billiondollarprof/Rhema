/*
 * components/work/BillsCard.tsx: bills from a doctor or the matron
 * (procedures, operations, bed fee and the rest).
 *
 * Where it shows:
 *   Home, Front Desk      "Bills to pay": every bill not paid yet, with Take
 *                         payment. Hidden when there is none.
 *   A patient's page      that patient's bills, for every member of staff
 *                         (Anthony, 2026-11-22: "let everyone see the
 *                         bill"): Not paid yet or Paid. The Front Desk takes
 *                         payment here too; the person who made a bill can
 *                         cancel it before it is paid.
 *
 * Why: the director's voice note and Anthony, 2026-11-21 and 22 (request
 * 235, part 3). A bill never expires.
 *
 * Each line's amount is the doctor's, filled in. The Front Desk can change
 * it before taking payment (request 239, 2026-11-22: "A set price only acts
 * as a suggestion"). The bill itself stays as the doctor wrote it.
 *
 * An inpatient's bill (request 240, 2026-11-23): Take payment first reads
 * the stay's statement and asks for the Balance (the stay's bills less the
 * deposits and payments since admission), which the Front Desk can still
 * change. When the deposits already cover it, it says so.
 *
 * Never: take payment from anybody but the Front Desk (the database checks).
 */
'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import PriceForm from './PriceForm'
import styles from './work.module.css'
import PinWindow from '@/components/confirm/PinWindow'
import type { StaffMember } from '@/lib/auth/session'
import { setsPrices, takesPayments } from '@/lib/auth/roles'
import { recall, remember } from '@/lib/cache/memory'
import { onChange } from '@/lib/live/changes'
import { waitedSince } from '@/lib/patients/age'
import { naira, type PaymentMode } from '@/lib/lab/lab'
import StayPill from '@/components/stay/StayPill'
import PrintBill, { type StayPaper } from '@/components/bills/PrintBill'
import {
  ALREADY_PAID,
  AMOUNT_CHANGED,
  CANCELLED,
  billDue,
  billTotal,
  discountPercent,
  listBills,
  loadStatement,
  payBill,
  setDiscount,
  voidBill,
  type Bill,
  type Statement,
  whyClosed,
} from '@/lib/bills/bills'

// ===== 1. The card =====
export default function BillsCard({
  client,
  staff,
  patientId,
}: {
  client: SupabaseClient
  staff: StaffMember
  // On a patient's page: that patient's bills, for everybody.
  patientId?: number
}) {
  const canPay = takesPayments(staff)
  // Home is for the Front Desk only.
  const shown = Boolean(patientId) || canPay
  const memoryKey = patientId ? `bills-${patientId}` : 'bills-to-pay'
  // The last list shown, at once, while a fresh one loads.
  const [bills, setBills] = useState<Bill[] | null>(() => recall(staff.id, memoryKey))
  const [paidFor, setPaidFor] = useState<number | null>(null)
  // Paid at another desk first, or cancelled: said on the card, because the
  // bill itself leaves the list.
  const [closed, setClosed] = useState<string[]>([])
  // The bills whose Take payment is open. If one leaves the list meanwhile, its
  // form goes with it, so the desk is told why.
  const payingBills = useRef(new Map<number, Bill>())

  // One line for each closed bill. "Payment saved" goes, because it has no name
  // and could be read as this bill's.
  const sayClosed = useCallback((bill: Bill, why: string) => {
    setPaidFor(null)
    setClosed((before) => [...before, `${bill.patient?.full_name ?? 'Bill'}: ${why}`])
  }, [])

  const load = useCallback(async () => {
    const found = await listBills(client, patientId ? { patientId } : { toPay: true })
    // No network: what is showing stays.
    if (!found) return
    setBills(remember(staff.id, memoryKey, found))
    const gone = [...payingBills.current.values()].filter(
      (was) => !found.some((bill) => bill.id === was.id && bill.status === was.status),
    )
    for (const was of gone) {
      payingBills.current.delete(was.id)
      const why = await whyClosed(client, was.id)
      if (why) sayClosed(was, why)
    }
  }, [client, staff.id, patientId, memoryKey, sayClosed])

  // Load now, then every 30 seconds, and at once when anything is saved.
  useEffect(() => {
    if (!shown) return
    let current = true
    const run = () => {
      if (current) void load()
    }
    const first = window.setTimeout(run, 0)
    const timer = window.setInterval(run, 30000)
    const stopListening = onChange(client, 'records', run)
    return () => {
      stopListening()
      current = false
      window.clearTimeout(first)
      window.clearInterval(timer)
    }
  }, [shown, load, client])

  // Nothing to show: no card at all, so the page stays quiet.
  if (!shown || !bills || (bills.length === 0 && !paidFor && closed.length === 0)) return null

  return (
    <div className={patientId ? `${styles.bare} ${styles.inPatient}` : styles.card} id="bills">
      <h3>
        {patientId ? 'Bills' : 'Bills to pay'}
        {!patientId && bills.length ? <span className={styles.count}>{bills.length}</span> : null}
      </h3>
      {/* Straight after a payment: its receipt, one tap away. */}
      {paidFor ? (
        <div className={styles.paidBar}>
          <span>Payment saved.</span>
          <Link className={styles.button} href={`/payments/receipt/?latest=${paidFor}`}>
            Print receipt
          </Link>
        </div>
      ) : null}
      {closed.map((words, at) => (
        <div key={at} className={styles.paidBar} role="alert">
          <span>{words}</span>
        </div>
      ))}
      <div className={styles.queue}>
        {bills.map((bill) => (
          <BillEntry
            key={bill.id}
            client={client}
            bill={bill}
            onHome={!patientId}
            canPay={canPay}
            seesStay={canPay || setsPrices(staff)}
            mine={bill.created_by === staff.id}
            isAdmin={Boolean(staff.can_admin)}
            onDone={load}
            onPaying={(now) => {
              if (now) payingBills.current.set(bill.id, bill)
              else payingBills.current.delete(bill.id)
            }}
            onClosed={(why) => sayClosed(bill, why)}
            onPaid={(paidPatient) => {
              setClosed([])
              setPaidFor(paidPatient)
              void load()
            }}
          />
        ))}
      </div>
    </div>
  )
}

// ===== 2. One bill =====
function BillEntry({
  client,
  bill,
  onHome,
  canPay,
  seesStay,
  mine,
  isAdmin,
  onDone,
  onPaying,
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
  // An admin may give a discount on a bill not paid yet (request 356).
  isAdmin: boolean
  // Loads the bills again, and is finished when the new ones show.
  onDone: () => Promise<void>
  // Told when Take payment opens and closes.
  onPaying: (open: boolean) => void
  onClosed: (why: string) => void
  onPaid: (patientId: number) => void
}) {
  // The discount when Take payment was opened; null when it is not open. If an
  // admin changes the discount meanwhile, the form closes, because the amounts
  // in it are the old ones.
  const [payingWith, setPayingWith] = useState<number | null>(null)
  const paying = payingWith !== null && payingWith === bill.discount
  const discountChanged = payingWith !== null && payingWith !== bill.discount
  const [asking, setAsking] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const open = bill.status === 'awaiting_payment'
  // An inpatient's bill: the stay's statement, read when Take payment opens.
  const [statement, setStatement] = useState<Statement | null>(null)
  const [reading, setReading] = useState(false)

  function openForm(discount: number) {
    onPaying(true)
    setPayingWith(discount)
  }
  function closeForm() {
    onPaying(false)
    setPayingWith(null)
  }

  async function startPaying() {
    setProblem(null)
    const discount = bill.discount
    if (!bill.admission_id) {
      openForm(discount)
      return
    }
    setReading(true)
    const found = await loadStatement(client, bill.patient_id)
    setReading(false)
    if (!found) {
      setProblem('The stay could not be read. Check the internet and try again.')
      return
    }
    setStatement(found.admitted && found.admission_id === bill.admission_id ? found : null)
    openForm(discount)
  }
  const balance = statement ? Number(statement.balance ?? 0) : null

  // Records the payment only if the amount is still the right one. For a stay,
  // the balance is read again: another bill's discount or a deposit taken at
  // another desk changes it while this form is open. If the amount changed,
  // the form closes, the bills load again, and nothing is recorded.
  async function pay(lines: { label: string; amount: number }[], mode: PaymentMode) {
    let answer: string | null = null
    // From here this function says what happened, not the list.
    onPaying(false)
    if (statement) {
      const now = await loadStatement(client, bill.patient_id)
      if (!now) {
        onPaying(true)
        return 'The payment could not be saved. Check the internet and try again.'
      }
      const same =
        now.admission_id === statement.admission_id && Number(now.balance ?? 0) === balance
      // Paid at another desk also changes the balance: say that, if so.
      if (!same) answer = (await whyClosed(client, bill.id)) ?? AMOUNT_CHANGED
    }
    answer ??= await payBill(client, bill.id, lines, mode, bill.discount, balance ?? billDue(bill))
    if (answer === AMOUNT_CHANGED || answer === ALREADY_PAID || answer === CANCELLED) {
      closeForm()
      if (answer === AMOUNT_CHANGED) setProblem(answer)
      else onClosed(answer)
      await onDone()
    } else if (answer) onPaying(true)
    return answer
  }

  // The stay's amounts for the printed bill, read when Print is tapped. A
  // stay that has ended has no balance to show.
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
          <small>
            By {bill.maker?.full_name ?? 'staff'} · {waitedSince(bill.created_at)} ago
          </small>
          {bill.note ? <small className={styles.note}>Note: {bill.note}</small> : null}
        </div>
      </div>

      <div className={styles.entryButtons}>
        {open ? <span className={styles.waitingPay}>Not paid yet</span> : <span>Paid</span>}
        {open && canPay && !paying ? (
          <button
            className={`${styles.button} ${styles.primary}`}
            disabled={reading}
            onClick={startPaying}
          >
            Take payment
          </button>
        ) : null}
        <PrintBill
          className={styles.button}
          paper={{
            patientName: bill.patient?.full_name ?? 'Patient',
            patientNumber: bill.patient?.patient_number,
            lines: bill.lines.map((line) => ({ item: line.item, amount: line.amount })),
            discount: bill.discount,
            billNo: bill.id,
            at: bill.created_at,
          }}
          readStay={showsStay ? readStay : undefined}
        />
        {open && mine && !asking ? (
          <button className={styles.button} onClick={() => setAsking(true)}>
            Cancel bill
          </button>
        ) : null}
      </div>

      {open && isAdmin ? <DiscountBox client={client} bill={bill} onDone={onDone} /> : null}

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
            onDone()
          }}
          onCancel={() => setAsking(false)}
        />
      ) : null}

      {problem ? <p className={styles.muted}>{problem}</p> : null}
      {open && discountChanged ? (
        <p className={styles.muted} role="alert">
          {AMOUNT_CHANGED}
        </p>
      ) : null}
      {paying && statement ? (
        <p className={styles.muted}>
          This stay: billed {naira(Number(statement.billed ?? 0))} · paid since admission{' '}
          {naira(Number(statement.paid ?? 0))} · <b>balance {naira(balance ?? 0)}</b>
        </p>
      ) : null}
      {paying && statement && (balance ?? 0) <= 0 ? (
        <p className={styles.muted}>
          The deposits already cover this bill
          {(balance ?? 0) < 0 ? `, with ${naira(-(balance ?? 0))} over` : ''}. Nothing to take.
        </p>
      ) : null}
      {paying && statement && (balance ?? 0) > 0 ? (
        // An inpatient: the balance, which the Front Desk may change.
        <PriceForm
          formId={`bill-${bill.id}`}
          labels={['Balance']}
          prices={[balance ?? 0]}
          save={pay}
          onCancel={closeForm}
          onDone={() => {
            closeForm()
            onPaid(bill.patient_id)
          }}
        />
      ) : null}
      {paying && !statement ? (
        // The doctor's amounts filled in; the Front Desk may change them.
        <PriceForm
          formId={`bill-${bill.id}`}
          labels={bill.discount > 0 ? ['After the discount'] : bill.lines.map((line) => line.item)}
          prices={bill.discount > 0 ? [billDue(bill)] : bill.lines.map((line) => line.amount)}
          fromDoctor={bill.discount > 0 ? [true] : bill.lines.map(() => true)}
          save={pay}
          onCancel={closeForm}
          onDone={() => {
            closeForm()
            onPaid(bill.patient_id)
          }}
        />
      ) : null}
    </div>
  )
}

// ===== 3. The discount box (an admin, a bill not paid yet) =====
// Typed in Naira; the share of the total shows beside it. Save puts it on the
// bill, Remove puts the full amount back (request 356).
function DiscountBox({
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
