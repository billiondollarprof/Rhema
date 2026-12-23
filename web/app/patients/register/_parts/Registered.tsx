/*
 * The patient is registered: their number, and what to do next.
 *
 * Why: lifted out of a page that had grown past 500 lines (request 363, 2026-12-23).
 *      It draws and tells the page; the page keeps the data and the saving.
 * Never: read or save anything by itself.
 */
'use client'

import type { useRouter } from 'next/navigation'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { StaffMember } from '@/lib/auth/session'
import Link from 'next/link'
import Icon from '@/components/shell/Icon'
import { type CardFee } from '../../_parts/PatientForm'
import SendToRoom from '../../_parts/SendToRoom'
import styles from '../../_parts/patients.module.css'
import findStyles from '../../_parts/find.module.css'
import fileStyles from '../../_parts/files.module.css'
import payStyles from '../../_parts/payments/payments.module.css'
import { ageFrom } from '@/lib/patients/age'
import { type Family, type PatientCard } from '@/lib/patients/patients'
import { naira, PAYMENT_MODES } from '@/lib/lab/lab'
import type { Dispatch, SetStateAction } from 'react'

export function Registered({
  savedFamily,
  saved,
  familyCard,
  fee,
  paying,
  feeSaved,
  payFee,
  problem,
  sentTo,
  sending,
  client,
  staff,
  setSending,
  setSentTo,
  joining,
  addMember,
  setSaved,
  setFee,
  setFormKey,
  startOver,
  familyId,
  router,
}: {
  savedFamily: Family | null
  saved: PatientCard
  familyCard: string | null
  fee: CardFee
  paying: boolean
  feeSaved: boolean
  payFee: (patientId: number, cardFee: CardFee) => Promise<void>
  problem: string | null
  sentTo: string | null
  sending: boolean
  client: SupabaseClient
  staff: StaffMember
  setSending: Dispatch<SetStateAction<boolean>>
  setSentTo: Dispatch<SetStateAction<string | null>>
  joining: boolean
  addMember: (patientId: number) => Promise<void>
  setSaved: Dispatch<SetStateAction<PatientCard | null>>
  setFee: Dispatch<SetStateAction<CardFee>>
  setFormKey: Dispatch<SetStateAction<number>>
  startOver: () => void
  familyId: number | null
  router: ReturnType<typeof useRouter>
}) {
  return (
    <div className={styles.page}>
      <div className={styles.head}>
        <h2>{savedFamily ? 'Family registered' : 'Patient registered'}</h2>
      </div>
      <div className={findStyles.ok}>
        <Icon name="reg" size={22} />
        <div>
          <small className={styles.muted}>Patient number</small>
          <br />
          <b>{saved.patient_number}</b>
        </div>
      </div>
      <p className={styles.muted}>
        {saved.full_name} · {ageFrom(saved.date_of_birth)}
        {familyCard && saved.family_id ? ` · Family ${familyCard}` : ''}
      </p>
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
      {/* ----- The card fee, if one was typed ----- */}
      {fee && paying ? <p className={styles.muted}>Saving the card fee…</p> : null}
      {fee && !paying && feeSaved ? (
        <div className={payStyles.paidBar}>
          <span>
            Card fee {naira(fee.amount)} paid by{' '}
            {PAYMENT_MODES.find(([value]) => value === fee.mode)?.[1]}.
          </span>
          <Link className={styles.button} href={`/payments/receipt/?latest=${saved.id}`}>
            Print receipt
          </Link>
        </div>
      ) : null}
      {fee && !paying && !feeSaved ? (
        <div className={findStyles.warn} role="alert">
          <b>The card fee was not saved</b>
          <p className={styles.muted}>
            The patient is registered. Check the network and save the fee again.
          </p>
          <div className={styles.buttons}>
            <button
              className={`${styles.button} ${styles.primary}`}
              onClick={() => payFee(saved.id, fee)}
            >
              Save the card fee again
            </button>
          </div>
        </div>
      ) : null}
      {problem ? <p className={styles.error}>{problem}</p> : null}
      {sentTo ? (
        <div className={findStyles.ok}>
          <b>Sent to {sentTo}</b>
        </div>
      ) : null}
      {sending ? (
        <SendToRoom
          client={client}
          staffId={staff.id}
          patientId={saved.id}
          patientName={saved.full_name}
          onCancel={() => setSending(false)}
          onSent={(room) => {
            setSending(false)
            setSentTo(room)
          }}
        />
      ) : (
        <div className={styles.buttons}>
          {!sentTo ? (
            <button
              className={`${styles.button} ${styles.primary}`}
              onClick={() => setSending(true)}
            >
              <Icon name="door" size={16} /> Send to room
            </button>
          ) : null}
          {saved.category === 'family' ? (
            <button
              className={`${styles.button} ${styles.familyButton}`}
              disabled={joining}
              onClick={() => addMember(saved.id)}
            >
              <Icon name="users" size={16} />{' '}
              {joining
                ? 'Starting…'
                : savedFamily
                  ? 'Add another family member'
                  : 'Add family member'}
            </button>
          ) : null}
          <button
            className={styles.button}
            onClick={() => {
              setSaved(null)
              setSentTo(null)
              setFee(null)
              setFormKey((key) => key + 1)
              startOver()
              if (familyId) router.push('/patients/register/')
            }}
          >
            Register another patient
          </button>
          <Link className={styles.button} href={`/patients/?p=${saved.id}`}>
            Open patient
          </Link>
        </div>
      )}
    </div>
  )
}
