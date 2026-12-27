/*
 * components/orders/BillForm.tsx: "Add a bill". A doctor, the matron or
 * anybody in a consulting room bills a patient, on the lines of the
 * hospital's Discharge / Billing Form.
 *
 * Why: the director's voice note and Anthony, 2026-11-21 and 22 (request
 * 235, part 3): bills and prices come from the doctor, "the system should be
 * able to automatically calculate the total... So the front desk sees it."
 *
 * How it goes:
 *   1. Each line: what it is for (Procedure, Operation, Bed fee and the
 *      rest, or a name used before, or Other to type a new one), its name,
 *      and its amount. The amount fills in from the standard price, else
 *      this person's last price for that name.
 *      A name typed with Other shows in the box, not "Other", and comes
 *      back as its own choice next time (request 240g, 2026-11-23: "that
 *      new name... becomes what appears in the field, not [Other]").
 *   2. "+ Add another line" for more. The total shows.
 *      A discount in naira, with its share beside it (request 365,
 *      2026-12-23: "Anyone who prepares bill can put discounts"), here and
 *      on the preview (request 367).
 *   3. Preview: the bill as the patient will see it, line by line, each
 *      line still open to change (request 240f). Then Send bill: the Front
 *      Desk sees it in Bills to pay. Then, for somebody with admin access,
 *      "Make these the standard prices?" for amounts that are new or not the
 *      standard.
 *
 * An inpatient (request 240, 2026-11-23): the bill starts with the lines
 * worked out from the stay: Medicines given (doses given × the price of a
 * dose), Take Home Drugs (prescriptions of the stay) and Laboratory tests,
 * paid or not. Under each, the names for the doctor; the receipt shows only
 * the line. At the bottom: billed before in this stay, paid since admission
 * (deposits too, and the drugs and tests already paid on their own), and
 * the balance.
 * Each of these three lines has a tick, "Put on this bill" (request 245,
 * 2026-11-24: "If a line is not selected, it should not appear on the
 * receipt"). Ticked: it needs an amount and goes on the bill, and the bill
 * settles what it is made of. Not ticked: it is left off, and what it is
 * made of stays for the next bill (the database settles only the lines on
 * the bill, 20261124094742). It starts ticked when it has an amount.
 *
 * Never: send a total. The database adds the lines up itself.
 *
 * Its pieces are in bill/ (request 363, 2026-12-23).
 */
'use client'
import PrintBill, { type StayPaper } from '@/components/bills/PrintBill'
import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import styles from './orders.module.css'
import { type Candidate } from './MakeStandard'
import DraftBack from '@/components/drafts/DraftBack'
import { useDraft } from '@/lib/drafts/drafts'
import { naira } from '@/lib/lab/lab'
import {
  addBill,
  billKindWords,
  balanceWords,
  loadStatement,
  sumOf,
  type BillKind,
  type Statement,
} from '@/lib/bills/bills'
import { withUnpriced } from '@/lib/bills/orders'
import { amountWrong, priceOf, readAmount } from '@/lib/prices/prices'
import type { PatientResult } from '@/lib/patients/patients'
import { emptyLine, newKey, withStay } from './bill/lines'
import { type Line, AutoLine } from './bill/AutoLine'
import { TypedLine } from './bill/TypedLine'
import { BillPreview } from './bill/BillPreview'
import { BillSent } from './bill/BillSent'
import BillSums, { type Before } from './bill/BillSums'
import TodaySoFar from './bill/TodaySoFar'
import { loadToday, todaySums, type TodayThing } from '@/lib/bills/today'
import DiscountField, { discountOf, discountProblem } from './bill/DiscountField'
import { boxValue, changedLine, picked, useBillPrices } from './bill/useBillPrices'

export default function BillForm({
  client,
  staffId,
  patient,
}: {
  client: SupabaseClient
  staffId: string
  patient: Pick<PatientResult, 'id' | 'full_name' | 'patient_number'>
}) {
  const [lines, setLines] = useState<Line[]>(() => [emptyLine()])
  const [note, setNote] = useState('')
  // The discount as typed, in naira (request 365).
  const [discount, setDiscount] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState<string | null>(null)
  // The stay's amounts as they were on the bill just sent, for its paper.
  const [sentStay, setSentStay] = useState<StayPaper | null>(null)
  // The lines that went, so the sent bill can still be printed (request 355).
  const [sentLines, setSentLines] = useState<{ item: string; amount: number }[]>([])
  const [toStandard, setToStandard] = useState<Candidate[]>([])
  // The receipt preview is open (request 240f).
  const [previewing, setPreviewing] = useState(false)

  // ===== 0. The stay: lines worked out from it, for an inpatient =====
  const [statement, setStatement] = useState<Statement | null>(null)
  // A medicine given with no price (request 247): the price of one dose the
  // doctor types, by the medicine's name. It adds into Medicines given, and
  // is offered as the drug's standard price after sending.
  const [dosePrices, setDosePrices] = useState<Record<string, string>>({})
  // Not admitted: what they had and paid today (request 370).
  const [today, setToday] = useState<TodayThing[]>([])
  // It could not be read, so nobody takes "Already paid ₦0" for the truth.
  const [notRead, setNotRead] = useState(false)
  // Still being read: no amounts and no preview yet, for the same reason.
  const [reading, setReading] = useState(true)
  useEffect(() => {
    let current = true
    void loadStatement(client, patient.id).then(async (read) => {
      const found = read?.admitted ? await withUnpriced(client, read) : read
      const todays = read && !read.admitted ? await loadToday(client, patient.id) : null
      if (!current) return
      setReading(false)
      setNotRead(!found || (!found.admitted && !todays))
      if (!found) return
      setStatement(found)
      if (todays) setToday(todays)
      // A line for each that has anything in it, even with no price yet:
      // then its amount box waits to be filled. Before the doctor's own lines.
      setLines((all) => withStay(all, found))
    })
    return () => {
      current = false
    }
  }, [client, patient.id])

  // ===== 1. The prices, and what a line can be for =====
  const { list, priceFor, choices } = useBillPrices(client)

  // The unsaved bill, kept 30 minutes on this device, like every form.
  const draft = useDraft({
    staffId,
    name: `bill-${patient.id}`,
    value: { lines, note, discount },
    isEmpty: (typed) =>
      !typed.note.trim() &&
      !typed.discount?.trim() &&
      typed.lines.every((line) => line.auto || (!line.kind && !line.item && !line.amount)),
    restore: (typed) => {
      const back = typed.lines.map((line) => ({ ...line, key: newKey() }))
      // The stay may be read before the draft is, or after it.
      setLines(statement ? withStay(back, statement) : back)
      setNote(typed.note)
      // A draft from before there was a discount has none.
      setDiscount(typed.discount ?? '')
    },
  })

  // ===== 2. Changing a line =====
  const change = (at: number, part: Partial<Omit<Line, 'key'>>) =>
    setLines((all) =>
      all.map((line, index) => (index === at ? changedLine(line, part, priceFor) : line)),
    )

  // A line of the stay left off this bill counts for nothing.
  const amounts = lines.map((line) => (line.auto && !line.on ? 0 : (readAmount(line.amount) ?? 0)))
  const total = amounts.reduce((sum, amount) => sum + amount, 0)
  // One that cannot be used counts for nothing until it is put right.
  const wrongDiscount = discountProblem(discount, total)
  const off = wrongDiscount ? 0 : discountOf(discount)
  // An inpatient: paid since admission, counting the drugs and tests of this
  // bill already paid on their own (the database counts them once the bill
  // covers them), and what this stay owes once this bill is added.
  // Only for the drug and test lines ticked onto this bill.
  const ticked = (kind: BillKind) =>
    lines.some((line) => line.auto && line.on && line.kind === kind)
  const paidSoFar = statement?.admitted
    ? Number(statement.paid ?? 0) +
      sumOf(
        [
          ...(ticked('take_home_drugs') ? (statement.prescriptions ?? []) : []),
          ...(ticked('lab_tests') ? (statement.labs ?? []) : []),
        ]
          .filter((one) => one.paid)
          .map((one) => one.amount),
      )
    : 0
  const stayBalance = statement?.admitted
    ? Number(statement.billed ?? 0) + total - off - paidSoFar
    : null
  // What came before this bill: the stay's other bills, or today.
  const before: Before = statement?.admitted
    ? {
        words: 'Billed before in this stay',
        total: Number(statement.billed ?? 0),
        paid: paidSoFar,
      }
    : { words: 'Today so far', ...todaySums(today) }

  // The same three amounts on the printed bill as on the preview.
  const stayPaper: StayPaper | null =
    stayBalance === null
      ? null
      : { paid: paidSoFar, otherBills: Number(statement?.billed ?? 0), balance: stayBalance }

  // Medicines given, worked out again when the doctor types a dose price.
  function typeDosePrice(medicine: string, typed: string) {
    const next = { ...dosePrices, [medicine]: typed }
    setDosePrices(next)
    const sum = sumOf(
      (statement?.medicines ?? []).map((one) =>
        one.amount != null ? one.amount : one.doses * (readAmount(next[one.medicine] ?? '') ?? 0),
      ),
    )
    setLines((all) =>
      all.map((line) =>
        line.auto && line.kind === 'medicines_given'
          ? { ...line, amount: sum > 0 ? String(sum) : '', on: sum > 0 ? true : line.on }
          : line,
      ),
    )
  }

  // Every line ready, or the words to show (Preview and Send both check,
  // and the discount after it).
  function readyLines(): { kind: BillKind; item: string; amount: number }[] | string {
    const ready: { kind: BillKind; item: string; amount: number }[] = []
    for (const line of lines) {
      // A doctor's line left empty, or a stay's line not ticked, is simply
      // not on the bill (request 245).
      if (!line.auto && !line.kind && !line.item.trim() && !line.amount.trim()) continue
      if (line.auto && !line.on) continue
      const amount = readAmount(line.amount)
      if (!line.kind || line.item.trim().length < 2 || amount === null) {
        return 'Each line needs what it is for, a name and an amount, like 5,000.'
      }
      ready.push({ kind: line.kind, item: line.item.trim(), amount })
    }
    if (!ready.length) return 'Add a line.'
    return ready
  }

  // ===== 3. Send =====
  async function send() {
    const ready = wrongDiscount ?? readyLines()
    if (typeof ready === 'string') {
      setError(ready)
      setPreviewing(false)
      return
    }
    setBusy(true)
    setError(null)
    const problem = await addBill(client, patient.id, ready, note, off)
    setBusy(false)
    if (problem) {
      setError(problem)
      return
    }
    draft.clear()
    // Amounts that are new, or not the standard: offer them as standard.
    // Not the lines worked out from the stay.
    const linePrices: Candidate[] = ready.flatMap((line) => {
      if (['medicines_given', 'take_home_drugs', 'lab_tests'].includes(line.kind)) return []
      const now = priceOf(list, 'procedure', line.item)
      return now === line.amount
        ? []
        : [{ kind: 'procedure' as const, item: line.item, amount: line.amount, now }]
    })
    // And a dose price typed for a medicine with none: the drug's standard
    // (request 247: "the system should be learning").
    const drugPrices: Candidate[] = Object.entries(dosePrices).flatMap(([medicine, typed]) => {
      const amount = readAmount(typed)
      return amount ? [{ kind: 'drug' as const, item: medicine, amount }] : []
    })
    setToStandard([...drugPrices, ...linePrices])
    setSentLines(
      ready.map((line) => ({ item: line.item || billKindWords(line.kind), amount: line.amount })),
    )
    setSentStay(stayPaper)
    setSent(`Bill sent to the Front Desk: ${naira(total - off)}.`)
  }

  // ===== 4. Sent =====
  if (sent)
    return (
      <BillSent
        sent={sent}
        client={client}
        toStandard={toStandard}
        patient={patient}
        sentLines={sentLines}
        discount={off}
        sentStay={sentStay}
      />
    )

  // ===== 4b. The preview: the receipt, line by line (request 240f) =====
  // The lines that will be sent (an empty line is left out).
  const checked = readyLines()
  const previewLines = typeof checked === 'string' ? [] : checked
  if (previewing)
    return (
      <>
        <BillPreview
          patient={patient}
          previewLines={previewLines}
          total={total}
          discount={off}
          today={today}
          before={before}
        />
        {notRead ? <NotRead /> : null}
        {/* Here too, so nobody goes back for it (request 367). */}
        <DiscountField
          total={total}
          typed={discount}
          onType={setDiscount}
          disabled={busy}
          balanceShown
        />
        {error ? <p className={styles.error}>{error}</p> : null}
        <div className={styles.buttons}>
          <button
            type="button"
            className={styles.button}
            disabled={busy}
            onClick={() => setPreviewing(false)}
          >
            Change
          </button>
          <PrintBill
            className={styles.button}
            disabled={wrongDiscount !== null}
            paper={{
              patientName: patient.full_name,
              patientNumber: patient.patient_number,
              lines: previewLines.map((line) => ({
                item: line.item || billKindWords(line.kind),
                amount: line.amount,
              })),
              discount: off,
              stay: stayPaper,
            }}
          />
          <button
            type="button"
            className={`${styles.button} ${styles.primary}`}
            onClick={send}
            disabled={busy || wrongDiscount !== null}
          >
            {busy ? 'Sending…' : 'Send bill'}
          </button>
        </div>
      </>
    )

  // ===== 5. The form =====
  return (
    <>
      {draft.restoredAt ? (
        <DraftBack
          savedAt={draft.restoredAt}
          what="bill"
          onContinue={draft.keep}
          onDiscard={() => {
            setLines(statement ? withStay([emptyLine()], statement) : [emptyLine()])
            setNote('')
            setDiscount('')
            draft.clear()
          }}
        />
      ) : null}

      <TodaySoFar things={today} />
      {/* ----- One block per line ----- */}
      {lines.map((line, index) =>
        line.auto ? (
          <AutoLine
            key={line.key}
            line={line}
            index={index}
            statement={statement}
            onAmount={(amount) => change(index, { amount })}
            onTick={(on) => change(index, { on })}
            dosePrices={dosePrices}
            onDosePrice={typeDosePrice}
          />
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

      {reading ? (
        <p>Reading what is already paid…</p>
      ) : total > 0 || before.total > 0 || before.paid > 0 ? (
        <BillSums total={total} discount={off} before={before} />
      ) : null}
      {notRead ? <NotRead /> : null}
      {total > 0 ? (
        <DiscountField total={total} typed={discount} onType={setDiscount} balanceShown />
      ) : null}

      {/* ----- A note for the Front Desk ----- */}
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

      {lines.some((line) => amountWrong(line.amount)) ||
      Object.values(dosePrices).some((price) => amountWrong(price)) ? (
        <p className={styles.error}>
          The amount in red is not an amount. Type it in naira, like 5,000.
        </p>
      ) : null}
      {error ? <p className={styles.error}>{error}</p> : null}
      <div className={styles.buttons}>
        <button
          type="button"
          className={`${styles.button} ${styles.primary}`}
          disabled={reading}
          onClick={() => {
            const ready = wrongDiscount ?? readyLines()
            if (typeof ready === 'string') setError(ready)
            else {
              setError(null)
              setPreviewing(true)
            }
          }}
        >
          Preview
        </button>
      </div>
    </>
  )
}

// ===== 6. What was paid could not be read =====
function NotRead() {
  return (
    <p className={styles.error}>
      What is already paid could not be read. Check the internet, then open this bill again.
    </p>
  )
}
