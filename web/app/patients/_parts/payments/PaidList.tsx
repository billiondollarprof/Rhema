/*
 * app/patients/_parts/payments/PaidList.tsx: the patient's payments so far,
 * each with its receipt.
 *
 * Why: lifted out of PaymentsCard.tsx, which had reached 500 lines (request
 * 365, 2026-12-23).
 * Never: read or save anything by itself.
 */
'use client'

import Link from 'next/link'
import styles from '../patients.module.css'
import payStyles from './payments.module.css'
import { naira } from '@/lib/lab/lab'
import { PURPOSE_WORDS, receiptCode, type Payment } from '@/lib/payments/payments'
import { HOSPITAL_TIME_ZONE } from '@/lib/time/zone'

export function PaidList({ payments }: { payments: Payment[] }) {
  if (payments.length === 0) return null
  return (
    <ul className={payStyles.payList}>
      {payments.map((payment) => (
        <li key={payment.id}>
          <span>
            <b>
              {PURPOSE_WORDS[payment.purpose]} · {naira(Number(payment.amount))}
            </b>
            <small>
              {receiptCode(payment.receipt_number, payment.received_at)} ·{' '}
              {new Date(payment.received_at).toLocaleString('en-GB', {
                timeZone: HOSPITAL_TIME_ZONE,
                day: 'numeric',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </small>
          </span>
          <Link className={styles.button} href={`/payments/receipt/?id=${payment.id}`}>
            Receipt
          </Link>
        </li>
      ))}
    </ul>
  )
}
