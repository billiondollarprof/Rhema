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
import { billKindWords, type BillKind } from '@/lib/bills/bills'
import type { TodayThing } from '@/lib/bills/today'
import BillSums, { type Before } from './BillSums'
import TodaySoFar from './TodaySoFar'
import type { PatientResult } from '@/lib/patients/patients'

export function BillPreview({
  patient,
  previewLines,
  total,
  discount,
  today,
  before,
}: {
  patient: Pick<PatientResult, 'id' | 'full_name' | 'patient_number'>
  previewLines: { kind: BillKind; item: string; amount: number }[]
  total: number
  discount: number
  // What a patient who is not admitted had today; empty for a stay.
  today: TodayThing[]
  before: Before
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
      {today.length ? <TodaySoFar things={today} /> : null}
      <BillSums total={total} discount={discount} before={before} />
    </div>
  )
}
