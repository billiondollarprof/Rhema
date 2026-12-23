/*
 * The card fee, on the registration form.
 *
 * Why: lifted out of a page that had grown past 500 lines (request 363, 2026-12-23).
 *      It draws and tells the page; the page keeps the data and the saving.
 * Never: read or save anything by itself.
 */
'use client'

import Icon from '@/components/shell/Icon'
import styles from '../patients.module.css'
import fileStyles from '../files.module.css'
import payStyles from '../payments/payments.module.css'
import { PAYMENT_MODES, type PaymentMode } from '@/lib/lab/lab'
import { type PatientDetails } from '@/lib/patients/patients'
import type { Dispatch, SetStateAction } from 'react'

export function PaymentPart({
  feeNeededNow,
  familyPaid,
  details,
  fee,
  shown,
  setFee,
  cardFee,
  mode,
  setMode,
}: {
  feeNeededNow: boolean
  familyPaid: { key: string; label: string; amount: string; detail: string }[] | undefined
  details: PatientDetails
  fee: string
  shown: Record<string, string>
  setFee: Dispatch<SetStateAction<string>>
  cardFee: number | undefined
  mode: PaymentMode
  setMode: Dispatch<SetStateAction<PaymentMode>>
}) {
  return (
    <section className={styles.card}>
      <div className={styles.sectionHead}>
        <i>
          <Icon name="file" />
        </i>
        <div>
          <b>Payment</b>
          <small>
            {feeNeededNow
              ? 'Leaving the family for a card of their own: the card fee is paid now.'
              : familyPaid && details.category === 'family'
                ? 'This family has paid before. Add a payment only if they are paying more now.'
                : 'The card fee, if the patient is paying now.'}
          </small>
        </div>
      </div>
      {familyPaid && details.category === 'family' ? (
        <div className={payStyles.familyPaid}>
          <span className={fileStyles.fieldTitle}>Already paid by this family</span>
          {familyPaid.length === 0 ? (
            <small>Nothing yet.</small>
          ) : (
            <ul>
              {familyPaid.map((item) => (
                <li key={item.key}>
                  <span>
                    {item.label}
                    <small>{item.detail}</small>
                  </span>
                  <b>{item.amount}</b>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
      <div className={styles.fields}>
        <div className={styles.field}>
          <label htmlFor="field-fee">
            {feeNeededNow
              ? 'Card fee'
              : familyPaid && details.category === 'family'
                ? 'Add a payment (optional)'
                : 'Card fee (optional)'}
          </label>
          <div className={payStyles.money}>
            <span aria-hidden="true">₦</span>
            <input
              id="field-fee"
              className={styles.input}
              inputMode="decimal"
              placeholder="0"
              value={fee}
              aria-invalid={shown.fee ? 'true' : undefined}
              onChange={(event) => setFee(event.target.value.replace(/[^\d.,\s]/g, ''))}
            />
          </div>
          {shown.fee ? <small className={styles.error}>{shown.fee}</small> : null}
          {cardFee && !(familyPaid && details.category === 'family' && !feeNeededNow) ? (
            <button
              type="button"
              className={payStyles.useFee}
              onClick={() => setFee(String(cardFee))}
            >
              Card fee on the price list: ₦{cardFee.toLocaleString('en-GB')}. Use it
            </button>
          ) : null}
        </div>
        <div className={styles.field}>
          <span className={fileStyles.fieldTitle}>Paid by</span>
          <div className={styles.segments} role="group" aria-label="Paid by">
            {PAYMENT_MODES.map(([value, words]) => (
              <button
                key={value}
                type="button"
                aria-pressed={mode === value}
                onClick={() => setMode(value)}
              >
                {words}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
