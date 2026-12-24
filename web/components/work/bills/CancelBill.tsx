/*
 * components/work/bills/CancelBill.tsx: the floating window that cancels a
 * bill, with the PIN (request 334), so a slip of the finger changes nothing.
 *
 * Why: Anthony, 2026-12-24 (request 368): "The system should just show the
 * amounts they are canceling and how much is left."
 *
 * Never: work out what is left here. The database does; when it cannot be
 * read, only the amount being cancelled shows.
 */
'use client'

import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import PinWindow from '@/components/confirm/PinWindow'
import { billDue, voidBill, type Bill } from '@/lib/bills/bills'
import { leftIfCancelled } from '@/lib/bills/orders'
import { naira } from '@/lib/lab/lab'
import styles from '../work.module.css'

export default function CancelBill({
  client,
  bill,
  onDone,
  onCancel,
}: {
  client: SupabaseClient
  bill: Bill
  onDone: () => void
  onCancel: () => void
}) {
  // undefined while it is being read, null when it could not be.
  const [left, setLeft] = useState<number | null | undefined>(undefined)
  useEffect(() => {
    let current = true
    void leftIfCancelled(client, { id: bill.id, admission_id: bill.admission_id }).then((found) => {
      if (current) setLeft(found)
    })
    return () => {
      current = false
    }
  }, [client, bill.id, bill.admission_id])

  return (
    <PinWindow
      title="Cancel this bill?"
      why="It is marked cancelled and can no longer be paid. It stays on record, with your name."
      action="Yes, cancel it"
      danger
      keepWords="Keep it"
      run={(pin) => voidBill(client, bill.id, pin)}
      onDone={onDone}
      onCancel={onCancel}
    >
      <div className={styles.cancelling}>
        <span>You are cancelling</span>
        <b>{naira(billDue(bill))}</b>
        {left === null ? null : (
          <>
            <span>
              {bill.admission_id ? 'Left to pay for this stay' : 'Left to pay on other bills'}
            </span>
            <b>{left === undefined ? '…' : naira(left)}</b>
          </>
        )}
      </div>
    </PinWindow>
  )
}
