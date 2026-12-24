/*
 * The bill as it will be sent, line by line, before sending.
 *
 * Why: lifted out of a page that had grown past 500 lines (request 363, 2026-12-23).
 *      It draws and tells the page; the page keeps the data and the saving.
 * Never: read or save anything by itself.
 */
'use client'

import styles from '../orders.module.css'
import { naira } from '@/lib/lab/lab'
import {
  balanceWords,
  billKindWords,
  discountPercent,
  type BillKind,
  type Statement,
} from '@/lib/bills/bills'
import type { PatientResult } from '@/lib/patients/patients'

export function BillPreview({
  patient,
  previewLines,
  total,
  discount,
  statement,
  paidSoFar,
  stayBalance,
}: {
  patient: Pick<PatientResult, 'id' | 'full_name' | 'patient_number'>
  previewLines: { kind: BillKind; item: string; amount: number }[]
  total: number
  discount: number
  statement: Statement | null
  paidSoFar: number
  stayBalance: number | null
}) {
  return (
    <div className={styles.preview} aria-label="Bill preview">
      <b>Bill preview</b>
      <p className={styles.muted}>
        {patient.full_name} · {patient.patient_number}
      </p>
      <ol className={styles.previewLines}>
        {previewLines.map((line, index) => (
          <li key={`${line.kind}-${index}`}>
            <span>{line.item || billKindWords(line.kind)}</span>
            <b>{naira(line.amount)}</b>
          </li>
        ))}
      </ol>
      <p className={styles.previewTotal}>
        <span>Total</span>
        <b>{naira(total)}</b>
      </p>
      {discount > 0 ? (
        <>
          <p className={styles.previewTotal}>
            <span>Discount ({discountPercent(discount, total)}%)</span>
            <b>- {naira(discount)}</b>
          </p>
          <p className={styles.previewTotal}>
            <span>To pay</span>
            <b>{naira(total - discount)}</b>
          </p>
        </>
      ) : null}
      {statement?.admitted ? (
        <>
          <p className={styles.previewTotal}>
            <span>Paid since admission</span>
            <b>{naira(paidSoFar)}</b>
          </p>
          {Number(statement.billed ?? 0) > 0 ? (
            <p className={styles.previewTotal}>
              <span>Billed before in this stay</span>
              <b>{naira(Number(statement.billed))}</b>
            </p>
          ) : null}
          <p className={styles.previewTotal}>
            <span>Balance</span>
            <b>{balanceWords(stayBalance ?? 0, naira)}</b>
          </p>
        </>
      ) : null}
    </div>
  )
}
