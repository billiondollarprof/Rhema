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
import { billKindWords, balanceWords, type BillKind, type Statement } from '@/lib/bills/bills'
import type { PatientResult } from '@/lib/patients/patients'

export function BillPreview({
  patient,
  previewLines,
  total,
  statement,
  paidSoFar,
  stayBalance,
}: {
  patient: Pick<PatientResult, 'id' | 'full_name'>
  previewLines: { kind: BillKind; item: string; amount: number }[]
  total: number
  statement: Statement | null
  paidSoFar: number
  stayBalance: number | null
}) {
  return (
    <div className={styles.preview} aria-label="Receipt preview">
      <b>Receipt preview</b>
      <p className={styles.muted}>{patient.full_name}</p>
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
