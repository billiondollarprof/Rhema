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
 *                         update or cancel it before it is paid.
 *   Notifications         the bills to pay, inside their notice (request 365).
 *
 * Why: the director's voice note and Anthony, 2026-11-21 and 22 (request
 * 235, part 3). A bill never expires.
 *
 * The amounts are the doctor's and the Front Desk cannot change them (request
 * 365, 2026-12-23, instead of 239). One bill, and what each person may do on
 * it, is in bills/BillEntry.tsx.
 *
 * Never: take payment from anybody but the Front Desk (the database checks).
 */
'use client'

import Link from 'next/link'
import { useCallback, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import BillEntry from './bills/BillEntry'
import { ClosedLines, useClosedWhilePaying } from './useClosedWhilePaying'
import styles from './work.module.css'
import type { StaffMember } from '@/lib/auth/session'
import { setsPrices, takesPayments } from '@/lib/auth/roles'
import { recall, remember } from '@/lib/cache/memory'
import { useRefresh } from '@/lib/live/useRefresh'
import { listBills, whyClosed, type Bill } from '@/lib/bills/bills'

// ===== 1. The card =====
export default function BillsCard({
  client,
  staff,
  patientId,
  bare = false,
}: {
  client: SupabaseClient
  staff: StaffMember
  // On a patient's page: that patient's bills, for everybody.
  patientId?: number
  // Inside a notice: no frame and no heading, the notice is the heading.
  bare?: boolean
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
  const why = useCallback((bill: Bill) => whyClosed(client, bill.id), [client])
  const { closed, watch, unsure, say, check, clear } = useClosedWhilePaying<Bill>(why)

  const load = useCallback(async () => {
    const found = await listBills(client, patientId ? { patientId } : { toPay: true })
    // No network: what is showing stays.
    if (!found) return false
    setBills(remember(staff.id, memoryKey, found))
    // "Payment saved" goes, because it has no name and could be read as the
    // closed bill's.
    if (
      await check((was) => found.some((bill) => bill.id === was.id && bill.status === was.status))
    )
      setPaidFor(null)
    return true
  }, [client, staff.id, patientId, memoryKey, check])

  // Now, every 30 seconds, and at once when anything is saved.
  useRefresh(client, shown, load)

  // A deposit or a payment closes a bill, so the list may be empty with
  // something still to say. Nothing to show: no card, so the page stays quiet.
  if (!shown || !bills || (bills.length === 0 && !paidFor && closed.length === 0)) return null

  return (
    <div
      className={
        bare ? styles.bare : patientId ? `${styles.bare} ${styles.inPatient}` : styles.card
      }
      id={bare ? undefined : 'bills'}
    >
      {bare ? null : (
        <h3>
          {patientId ? 'Bills' : 'Bills to pay'}
          {!patientId && bills.length ? <span className={styles.count}>{bills.length}</span> : null}
        </h3>
      )}
      {/* Straight after a payment: its receipt, one tap away. */}
      {paidFor ? (
        <div className={styles.paidBar}>
          <span>Payment saved.</span>
          <Link className={styles.button} href={`/payments/receipt/?latest=${paidFor}`}>
            Print receipt
          </Link>
        </div>
      ) : null}
      <ClosedLines lines={closed} />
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
            canChange={
              Boolean(staff.can_admin) || (bill.created_by === staff.id && setsPrices(staff))
            }
            onDone={load}
            onPaying={(now) => watch(bill, now)}
            onUnsure={() => unsure(bill)}
            onClosed={(words) => {
              setPaidFor(null)
              say(bill, words)
            }}
            onPaid={(paidPatient) => {
              clear()
              setPaidFor(paidPatient)
              void load()
            }}
          />
        ))}
      </div>
    </div>
  )
}
