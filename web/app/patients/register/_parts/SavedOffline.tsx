/*
 * No network: the patient is saved on this device and registers later.
 *
 * Why: lifted out of a page that had grown past 500 lines (request 363, 2026-12-23).
 *      It draws and tells the page; the page keeps the data and the saving.
 * Never: read or save anything by itself.
 */
'use client'

import Link from 'next/link'
import Icon from '@/components/shell/Icon'
import { type CardFee } from '../../_parts/PatientForm'
import styles from '../../_parts/patients.module.css'
import fileStyles from '../../_parts/files.module.css'
import type { Dispatch, SetStateAction } from 'react'

export function SavedOffline({
  queued,
  fee,
  setQueued,
  setFormKey,
}: {
  queued: string
  fee: CardFee
  setQueued: Dispatch<SetStateAction<string | null>>
  setFormKey: Dispatch<SetStateAction<number>>
}) {
  return (
    <div className={styles.page}>
      <div className={styles.head}>
        <h2>Registering…</h2>
      </div>
      <div className={fileStyles.waitingCard}>
        <Icon name="reg" size={22} />
        <div>
          <b>{queued}</b>
          <small>
            No network. Saved on this device. It registers by itself when the network is back.
            {fee ? ' Take the card fee on the patient’s page once it is registered.' : ''}
          </small>
        </div>
      </div>
      <div className={styles.buttons}>
        <button
          className={`${styles.button} ${styles.primary}`}
          onClick={() => {
            setQueued(null)
            setFormKey((key) => key + 1)
          }}
        >
          Register another patient
        </button>
        <Link className={styles.button} href="/">
          Home
        </Link>
      </div>
    </div>
  )
}
