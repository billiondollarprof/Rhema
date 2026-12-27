/*
 * components/orders/EditBill.tsx: change a bill that was sent and not paid.
 *
 * Why: Anthony, 2026-12-23 (request 365): the Front Desk does not change a
 * bill; whoever made it, or an admin, does. Saving asks for the person's own
 * PIN first (372, 2026-12-27). The database keeps what it said
 * before, and the bill then shows who changed it.
 *
 * A line worked out from the patient's stay (Medicines given, Take Home Drugs,
 * Laboratory tests) keeps its name. Its amount can change, or it can be taken
 * off, and what it is made of waits for the next bill. Medicines given stays
 * while a later bill counts the doses after it.
 *
 * Never: change a bill once it is paid (the database refuses it too).
 */
'use client'

import Link from 'next/link'
import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import styles from './orders.module.css'
import PrintBill from '@/components/bills/PrintBill'
import PinWindow from '@/components/confirm/PinWindow'
import { billDue, editBill, type Bill, type BillKind } from '@/lib/bills/bills'
import { naira } from '@/lib/lab/lab'
import { amountWrong, readAmount } from '@/lib/prices/prices'
import type { Line } from './bill/AutoLine'
import DiscountField, { discountOf, discountProblem } from './bill/DiscountField'
import { emptyLine, newKey } from './bill/lines'
import { TypedLine } from './bill/TypedLine'
import { boxValue, changedLine, picked, useBillPrices } from './bill/useBillPrices'

const FROM_STAY = ['medicines_given', 'take_home_drugs', 'lab_tests']

type Ready = { kind: BillKind; item: string; amount: number }

export default function EditBill({ client, bill }: { client: SupabaseClient; bill: Bill }) {
  const [lines, setLines] = useState<Line[]>(() =>
    bill.lines.map((line) => ({
      key: newKey(),
      kind: line.kind,
      item: line.item,
      amount: String(line.amount),
      auto: Boolean(bill.admission_id) && FROM_STAY.includes(line.kind),
    })),
  )
  const [note, setNote] = useState(bill.note ?? '')
  const [discount, setDiscount] = useState(bill.discount > 0 ? String(bill.discount) : '')
  // The bill ready to save, while the window asks for the PIN.
  const [asking, setAsking] = useState<Ready[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<Ready[] | null>(null)
  const { priceFor, choices } = useBillPrices(client)

  const change = (at: number, part: Partial<Omit<Line, 'key'>>) =>
    setLines((all) =>
      all.map((line, index) => (index === at ? changedLine(line, part, priceFor) : line)),
    )
  const total = lines.reduce((sum, line) => sum + (readAmount(line.amount) ?? 0), 0)
  const off = discountOf(discount)
  const back = `/patients/?p=${bill.patient_id}`

  // ===== 1. Check it, then ask for the PIN =====
  function save() {
    const ready: Ready[] = []
    for (const line of lines) {
      if (!line.kind && !line.item.trim() && !line.amount.trim()) continue
      const amount = readAmount(line.amount)
      if (!line.kind || line.item.trim().length < 2 || amount === null) {
        setError('Each line needs what it is for, a name and an amount, like 5,000.')
        return
      }
      ready.push({ kind: line.kind, item: line.item.trim(), amount })
    }
    const wrong = ready.length ? discountProblem(discount, total) : 'A bill needs a line.'
    if (wrong) {
      setError(wrong)
      return
    }
    setError(null)
    setAsking(ready)
  }

  // ===== 2. Saved =====
  if (saved)
    return (
      <>
        <p className={styles.good}>Bill changed. To pay: {naira(total - off)}.</p>
        <div className={styles.buttons}>
          {/* A stay's bill prints with its balance, from the patient's page. */}
          {bill.admission_id ? null : (
            <PrintBill
              className={styles.button}
              paper={{
                patientName: bill.patient?.full_name ?? 'Patient',
                patientNumber: bill.patient?.patient_number,
                lines: saved,
                discount: off,
                deposited: bill.deposited,
                billNo: bill.id,
                at: bill.created_at,
              }}
            />
          )}
          <Link className={`${styles.button} ${styles.primary}`} href={back}>
            Back to patient
          </Link>
        </div>
      </>
    )

  // ===== 3. The form =====
  return (
    <>
      {bill.deposited > 0 ? (
        <p className={styles.muted}>
          Deposit paid on this bill: {naira(bill.deposited)}. It cannot go below that.
        </p>
      ) : null}
      {lines.map((line, index) =>
        line.auto ? (
          <div key={line.key} className={styles.drug}>
            <div className={styles.drugTop}>
              <b>{line.item}</b>
              {lines.length > 1 ? (
                <button
                  type="button"
                  className={`${styles.button} ${styles.small}`}
                  onClick={() => setLines((all) => all.filter((_, at) => at !== index))}
                >
                  Remove
                </button>
              ) : null}
            </div>
            <div>
              <label className={styles.label} htmlFor={`bill-amount-${index}`}>
                Amount ₦
              </label>
              <input
                id={`bill-amount-${index}`}
                className={styles.input}
                inputMode="decimal"
                aria-invalid={amountWrong(line.amount) ? 'true' : undefined}
                value={line.amount}
                onChange={(event) =>
                  change(index, { amount: event.target.value.replace(/[^\d.,\s]/g, '') })
                }
              />
            </div>
          </div>
        ) : (
          <TypedLine
            key={line.key}
            line={line}
            index={index}
            lines={lines}
            setLines={setLines}
            boxValue={boxValue}
            choices={choices}
            pick={(at, value) => change(at, picked(value))}
            change={change}
          />
        ),
      )}
      <div className={styles.buttons}>
        <button
          type="button"
          className={styles.button}
          onClick={() => setLines((all) => [...all, emptyLine()])}
          disabled={lines.length >= 40}
        >
          + Add another line
        </button>
      </div>
      <p className={styles.total}>
        Total <b>{naira(total)}</b>
      </p>
      <DiscountField total={total} typed={discount} onType={setDiscount} />
      <div>
        <label className={styles.label} htmlFor="bill-note">
          Note (optional)
        </label>
        <textarea
          id="bill-note"
          className={styles.input}
          maxLength={500}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </div>
      {error ? <p className={styles.error}>{error}</p> : null}
      <div className={styles.buttons}>
        <Link className={styles.button} href={back}>
          Cancel
        </Link>
        <button type="button" className={`${styles.button} ${styles.primary}`} onClick={save}>
          Save bill
        </button>
      </div>
      {asking ? (
        <PinWindow
          title="Update this bill?"
          why="It replaces the bill that was sent. Your name is kept on the change."
          action="Yes, update it"
          danger={false}
          run={(pin) => editBill(client, bill, asking, note, off, pin)}
          onDone={() => {
            setSaved(asking)
            setAsking(null)
          }}
          onCancel={() => setAsking(null)}
        >
          <p className={styles.total}>
            The bill was {naira(billDue(bill))}, now <b>{naira(total - off)}</b>
          </p>
        </PinWindow>
      ) : null}
    </>
  )
}
