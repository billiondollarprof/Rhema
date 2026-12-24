/*
 * The medicines that expire soon.
 *
 * Why: lifted out of a page that had grown past 500 lines (request 363, 2026-12-23).
 *      It draws and tells the page; the page keeps the data and the saving.
 * Never: read or save anything by itself.
 */
'use client'

import styles from '../../_parts/pharmacy.module.css'
import { type ExpiringBatch } from '@/lib/medicines/medicines'
import type { Dispatch, SetStateAction } from 'react'
import { hospitalToday } from '@/lib/time/serverTime'

export function ExpiringSoon({
  expiring,
  setSearch,
  setStockFor,
}: {
  expiring: ExpiringBatch[]
  setSearch: Dispatch<SetStateAction<string>>
  setStockFor: Dispatch<SetStateAction<number | null>>
}) {
  return (
    <div className={`${styles.card} ${styles.alertCard}`}>
      <div className={styles.sectionHead}>
        <b>Expiring soon ({expiring.length})</b>
      </div>
      <p className={styles.muted}>
        Stock that expires within 90 days. Check the shelf, and use Correct the count with Expired
        for any that has gone off.
      </p>
      {expiring.map((batch) => {
        const past = batch.expiry_date < hospitalToday()
        return (
          <button
            key={batch.id}
            type="button"
            className={styles.alertRow}
            onClick={() => {
              setSearch(batch.medicine?.name ?? '')
              setStockFor(batch.medicine_id)
            }}
          >
            <span>
              <b>{batch.medicine?.name ?? 'Medicine'}</b>
              {batch.medicine?.strength ? ` · ${batch.medicine.strength}` : ''}
            </span>
            <small className={past ? styles.expired : undefined}>
              {past ? 'Expired' : 'Expires'}{' '}
              {new Date(batch.expiry_date).toLocaleDateString('en-GB', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}{' '}
              · {Number(batch.change)} added
            </small>
          </button>
        )
      })}
    </div>
  )
}
