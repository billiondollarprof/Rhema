/*
 * The old file is saved: its number, and what to do next.
 *
 * Why: lifted out of a page that had grown past 500 lines (request 363, 2026-12-23).
 *      It draws and tells the page; the page keeps the data and the saving.
 * Never: read or save anything by itself.
 */
'use client'

import type { useRouter } from 'next/navigation'
import type { SupabaseClient } from '@supabase/supabase-js'
import Link from 'next/link'
import Icon from '@/components/shell/Icon'
import styles from '../../_parts/patients.module.css'
import findStyles from '../../_parts/find.module.css'
import fileStyles from '../../_parts/files.module.css'
import type { ReadyFile } from '@/lib/files/files'
import { type Family, startFamily, type Category, type PatientCard } from '@/lib/patients/patients'
import type { Dispatch, SetStateAction } from 'react'

export function OldFileSaved({
  savedFamily,
  saved,
  progress,
  failed,
  sentCount,
  busy,
  setBusy,
  sendFiles,
  joining,
  setJoining,
  client,
  setProblem,
  router,
  setFamilyId,
  startAgain,
  setCategory,
  problem,
}: {
  savedFamily: Family | null
  saved: PatientCard
  progress: string | null
  failed: ReadyFile[]
  sentCount: number
  busy: boolean
  setBusy: Dispatch<SetStateAction<boolean>>
  sendFiles: (patient: PatientCard, list: ReadyFile[]) => Promise<void>
  joining: boolean
  setJoining: Dispatch<SetStateAction<boolean>>
  client: SupabaseClient
  setProblem: Dispatch<SetStateAction<string | null>>
  router: ReturnType<typeof useRouter>
  setFamilyId: Dispatch<SetStateAction<number | null>>
  startAgain: () => void
  setCategory: Dispatch<SetStateAction<'' | Category>>
  problem: string | null
}) {
  return (
    <div className={styles.page}>
      <div className={styles.head}>
        <h2>{savedFamily ? 'Family registered' : 'Patient registered'}</h2>
      </div>
      {/* A new family: its name, number and the day it was registered. */}
      {savedFamily ? (
        <div className={fileStyles.familyBanner}>
          <Icon name="users" size={18} />
          <span>
            <b>{savedFamily.name}</b> family · {savedFamily.family_number} · registered{' '}
            {new Date(savedFamily.created_at).toLocaleDateString('en-GB', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })}
          </span>
        </div>
      ) : null}
      <div className={findStyles.ok}>
        <Icon name="file" size={22} />
        <div>
          <small className={styles.muted}>Patient number</small>
          <br />
          <b>{saved.patient_number}</b>
        </div>
      </div>
      <p className={styles.muted}>
        {saved.phone ? `${saved.full_name} · ${saved.phone}` : saved.full_name}
      </p>
      {progress ? <p className={styles.muted}>{progress}</p> : null}
      {!progress ? (
        <p className={failed.length ? styles.error : styles.muted}>
          {sentCount === 0 && failed.length === 0
            ? 'No file attached.'
            : sentCount === 1
              ? '1 file attached.'
              : `${sentCount} files attached.`}
          {failed.length
            ? ` ${failed.length === 1 ? '1 file was' : `${failed.length} files were`} not sent. Check the network and try again.`
            : ''}
        </p>
      ) : null}
      <div className={styles.buttons}>
        {failed.length && !progress ? (
          <button
            className={`${styles.button} ${styles.primary}`}
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              await sendFiles(saved, failed)
              setBusy(false)
            }}
          >
            Try again
          </button>
        ) : null}
        {/* A family: add the next member from their old file too
                (request 227o), the same as on Register patient. */}
        {saved.category === 'family' ? (
          <button
            className={`${styles.button} ${styles.primary}`}
            disabled={busy || joining}
            onClick={async () => {
              setJoining(true)
              const family = await startFamily(client, saved.id)
              setJoining(false)
              if (!family) {
                setProblem('The family could not be started. Check the network and try again.')
                return
              }
              router.push(`/patients/old-file/?family=${family}`)
              setFamilyId(family)
              startAgain()
              setCategory('family')
            }}
          >
            <Icon name="users" size={16} />{' '}
            {joining
              ? 'Starting…'
              : savedFamily
                ? 'Add another family member'
                : 'Add family member'}
          </button>
        ) : null}
        {problem ? <p className={styles.error}>{problem}</p> : null}
        <button className={styles.button} disabled={busy} onClick={startAgain}>
          Register another old file
        </button>
        <Link className={styles.button} href={`/patients/?p=${saved.id}`}>
          Open patient
        </Link>
      </div>
    </div>
  )
}
