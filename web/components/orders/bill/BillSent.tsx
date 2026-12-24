/*
 * The bill is sent: print it, or go back to the patient.
 *
 * Why: lifted out of a page that had grown past 500 lines (request 363, 2026-12-23).
 *      It draws and tells the page; the page keeps the data and the saving.
 * Never: read or save anything by itself.
 */
'use client'

import Link from 'next/link'
import PrintBill, { type StayPaper } from '@/components/bills/PrintBill'
import type { SupabaseClient } from '@supabase/supabase-js'
import styles from '../orders.module.css'
import MakeStandard, { type Candidate } from '../MakeStandard'
import type { PatientResult } from '@/lib/patients/patients'

export function BillSent({
  sent,
  client,
  toStandard,
  patient,
  sentLines,
  discount,
  sentStay,
}: {
  sent: string
  client: SupabaseClient<any, 'public', 'public', any, any>
  toStandard: Candidate[]
  patient: Pick<PatientResult, 'id' | 'full_name' | 'patient_number'>
  sentLines: { item: string; amount: number }[]
  discount: number
  sentStay: StayPaper | null
}) {
  return (
    <>
      <p className={styles.good}>{sent}</p>
      <MakeStandard client={client} candidates={toStandard} />
      <div className={styles.buttons}>
        <PrintBill
          className={styles.button}
          paper={{
            patientName: patient.full_name,
            patientNumber: patient.patient_number,
            lines: sentLines,
            discount,
            stay: sentStay,
          }}
        />
        <Link className={`${styles.button} ${styles.primary}`} href={`/patients/?p=${patient.id}`}>
          Back to patient
        </Link>
        <Link className={styles.button} href="/">
          Home
        </Link>
      </div>
    </>
  )
}
