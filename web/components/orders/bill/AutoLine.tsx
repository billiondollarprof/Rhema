/*
 * A bill line worked out from the stay: its name is fixed, its amount can
 * change, and what it is made of shows under it, with Paid beneath each part
 * already paid for (request 370).
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: name a medicine or a test on the receipt.
 */
'use client'

import styles from '../orders.module.css'
import PaidMark from './PaidMark'
import { naira } from '@/lib/lab/lab'
import { type BillKind, type Statement } from '@/lib/bills/bills'
import { amountWrong, readAmount } from '@/lib/prices/prices'

// One line as typed: the kind, its name and its amount, as text. auto: a
// line worked out from the stay (its kind and name are fixed).
// on: a line worked out from the stay is ticked to go on this bill.
// from: what the stay held when the line was worked out, so a draft put back
// can tell when that has changed.
export type Line = {
  key: number
  kind: BillKind | ''
  item: string
  amount: string
  auto?: boolean
  on?: boolean
  from?: string
}

// ===== 6. A line worked out from the stay =====
// Its name is fixed; its amount can change. Under it, what it is made of,
// for the doctor only (the receipt never names a medicine or a test).
export function AutoLine({
  line,
  index,
  statement,
  onAmount,
  onTick,
  dosePrices,
  onDosePrice,
}: {
  line: Line
  index: number
  statement: Statement | null
  onAmount: (amount: string) => void
  onTick: (on: boolean) => void
  dosePrices: Record<string, string>
  onDosePrice: (medicine: string, typed: string) => void
}) {
  // Medicines with no price: a box each for the price of one dose (247).
  const unpriced =
    line.kind === 'medicines_given'
      ? (statement?.medicines ?? []).filter((one) => one.amount == null)
      : []
  // What the line is made of. paid: only for an order; a dose given has none.
  const parts: { words: string; amount: number | null; paid?: boolean }[] =
    line.kind === 'medicines_given'
      ? (statement?.medicines ?? [])
          .filter((one) => one.amount != null)
          .map((one) => ({
            words: `${one.medicine}: ${naira(Number(one.dose_price))} × ${one.doses}`,
            amount: Number(one.amount),
          }))
      : line.kind === 'take_home_drugs'
        ? (statement?.prescriptions ?? []).map((one) => ({ ...one, words: one.drugs }))
        : (statement?.labs ?? []).map((one) => ({ ...one, words: one.tests }))
  // Drugs or tests nobody has priced (request 368).
  const noPrice = (
    line.kind === 'take_home_drugs'
      ? (statement?.prescriptions ?? [])
      : line.kind === 'lab_tests'
        ? (statement?.labs ?? [])
        : []
  ).flatMap((one) => one.unpriced ?? [])
  return (
    <div className={styles.drug}>
      <div className={styles.drugTop}>
        <b>{line.item}</b>
      </div>
      <label className={styles.standardRow}>
        <input
          type="checkbox"
          checked={Boolean(line.on)}
          onChange={(event) => onTick(event.target.checked)}
        />
        <span>Put on this bill</span>
      </label>
      {/* Open, so what is already paid is seen at once (request 370). */}
      {parts.length ? (
        <ul className={styles.paidList}>
          {parts.map((part, at) => (
            <li key={`${part.words}-${at}`}>
              <span>
                {part.words}
                {part.paid === undefined ? null : (
                  <PaidMark
                    amount={Number(part.amount ?? 0)}
                    left={part.paid ? 0 : Number(part.amount ?? 0) || null}
                  />
                )}
              </span>
              <b>{part.amount ? naira(Number(part.amount)) : 'No price'}</b>
            </li>
          ))}
        </ul>
      ) : null}
      {/* No price on the chart or the list: type one dose's price. */}
      {unpriced.map((one, at) => (
        <div key={one.medicine} className={styles.priceRow}>
          <label htmlFor={`dose-price-${index}-${at}`}>
            {one.medicine} × {one.doses}: price of one dose ₦
          </label>
          <input
            id={`dose-price-${index}-${at}`}
            className={styles.input}
            inputMode="decimal"
            placeholder="No price yet"
            aria-invalid={amountWrong(dosePrices[one.medicine]) ? 'true' : undefined}
            value={dosePrices[one.medicine] ?? ''}
            onChange={(event) =>
              onDosePrice(one.medicine, event.target.value.replace(/[^\d.,\s]/g, ''))
            }
          />
          {/* The worked total, so one dose's price reads plainly (2026-11-25). */}
          {readAmount(dosePrices[one.medicine] ?? '') ? (
            <small className={styles.muted}>
              × {one.doses} = {naira((readAmount(dosePrices[one.medicine] ?? '') ?? 0) * one.doses)}
            </small>
          ) : null}
        </div>
      ))}
      {noPrice.length > 0 ? (
        <p className={styles.muted}>
          No price yet for {noPrice.join(', ')}. To put this on the bill, tick it and type the whole
          amount.
        </p>
      ) : null}
      {/* Not ticked: no amount, and it stays for the next bill. */}
      {line.on ? (
        <div>
          <label className={styles.label} htmlFor={`bill-amount-${index}`}>
            Amount ₦
          </label>
          <input
            id={`bill-amount-${index}`}
            className={styles.input}
            inputMode="decimal"
            // No price on some of it yet: the doctor types the amount.
            placeholder="Type the amount"
            aria-invalid={amountWrong(line.amount) ? 'true' : undefined}
            value={line.amount}
            onChange={(event) => onAmount(event.target.value.replace(/[^\d.,\s]/g, ''))}
          />
        </div>
      ) : (
        <p className={styles.muted}>Left off this bill. It stays for the next one.</p>
      )}
    </div>
  )
}
