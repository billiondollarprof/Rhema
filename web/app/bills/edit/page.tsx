/*
 * app/bills/edit/page.tsx: Update bill, for one bill not paid yet (?b=12).
 *
 * Why: request 365 (Anthony, 2026-12-23): only an admin, or the person who
 * made a bill, changes it, and only before it is paid.
 *
 * Never: open for anybody else. The database checks again when it is saved.
 */
'use client'

import Link from 'next/link'
import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import EditBill from '@/components/orders/EditBill'
import styles from '@/components/orders/orders.module.css'
import AppShell from '@/components/shell/AppShell'
import { useRightPage } from '@/lib/auth/routes'
import { setsPrices } from '@/lib/auth/roles'
import { useAuth } from '@/lib/auth/session'
import { getBill, type Bill } from '@/lib/bills/bills'

function EditBillScreen() {
  const auth = useAuth()
  useRightPage(auth.status, '/bills/edit/')
  const billId = Number(useSearchParams().get('b')) || 0
  const { client, staff } = auth
  // 'loading', the bill, null: no such bill, 'unread': no network.
  const [bill, setBill] = useState<Bill | null | 'loading' | 'unread'>('loading')

  // ===== 1. The bill from the address =====
  useEffect(() => {
    if (!client || auth.status !== 'ready') return
    let current = true
    void getBill(client, billId).then((found) => {
      if (current) setBill(found === undefined ? 'unread' : found)
    })
    return () => {
      current = false
    }
  }, [client, billId, auth.status])

  if (auth.status !== 'ready' || !client || !staff) return null

  // ===== 2. Who may, and the form =====
  let stop: string | null = null
  if (bill === 'unread') stop = 'The bill could not be read. Check the internet and try again.'
  else if (bill === null) stop = 'Open the patient first, then Update bill.'
  else if (bill !== 'loading') {
    if (bill.status === 'paid') stop = 'This bill is already paid, so it cannot be changed.'
    else if (bill.status === 'voided') stop = 'This bill was cancelled.'
    else if (!staff.can_admin && !(bill.created_by === staff.id && setsPrices(staff)))
      stop = 'Only an admin, or who made the bill, changes it.'
  }

  return (
    <AppShell>
      <div className={styles.card}>
        <h2>Update bill</h2>
        {stop ? (
          <>
            <p className={styles.muted}>{stop}</p>
            <div className={styles.buttons}>
              <Link className={styles.button} href="/patients/">
                Patients
              </Link>
            </div>
          </>
        ) : bill === 'loading' || bill === 'unread' || !bill ? (
          <p className={styles.muted}>Loading the bill…</p>
        ) : (
          <>
            <p>
              <b>{bill.patient?.full_name ?? 'Patient'}</b> · {bill.patient?.patient_number}
            </p>
            <EditBill client={client} bill={bill} />
          </>
        )}
      </div>
    </AppShell>
  )
}

// The address is read in the browser, so the page waits for it.
export default function EditBillPage() {
  return (
    <Suspense fallback={null}>
      <EditBillScreen />
    </Suspense>
  )
}
