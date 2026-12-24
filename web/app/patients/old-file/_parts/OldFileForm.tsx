/*
 * The old file's own form: the month, the name, the phone, and the rest of
 * the card.
 *
 * Why: lifted out of a page that had grown past 500 lines (request 363, 2026-12-23).
 *      It draws and tells the page; the page keeps the data and the saving.
 * Never: read or save anything by itself.
 */
'use client'

import type { SupabaseClient } from '@supabase/supabase-js'
import type { StaffMember } from '@/lib/auth/session'
import FilePicker from '../../_parts/FilePicker'
import styles from '../../_parts/patients.module.css'
import fileStyles from '../../_parts/files.module.css'
import payStyles from '../../_parts/payments/payments.module.css'
import type { ReadyFile } from '@/lib/files/files'
import { type Category, type Sex } from '@/lib/patients/patients'
import { ageFrom } from '@/lib/patients/age'
import { MoreDetails } from './MoreDetails'
import { AntenatalBox } from './AntenatalBox'
import type { Dispatch, SetStateAction } from 'react'
import { hospitalToday } from '@/lib/time/serverTime'

export function OldFileForm({
  month,
  setMonth,
  name,
  tried,
  nameWrong,
  setName,
  phone,
  phoneWrong,
  setPhone,
  born,
  bornWrong,
  setBorn,
  sex,
  setSex,
  familyId,
  category,
  setCategory,
  familyCard,
  emptyAntenatal,
  antenatal,
  setAnte,
  more,
  setMorePart,
  client,
  staff,
  emailWrong,
  kinPhoneWrong,
  files,
  setFiles,
  busy,
  problem,
  save,
  newFamily,
}: {
  month: string
  setMonth: Dispatch<SetStateAction<string>>
  name: string
  tried: boolean
  nameWrong: 'Type the full name.' | null
  setName: Dispatch<SetStateAction<string>>
  phone: string
  phoneWrong: 'Type an 11 digit phone number, like 08031234567.' | null
  setPhone: Dispatch<SetStateAction<string>>
  born: string
  bornWrong: 'The date of birth cannot be in the future.' | null
  setBorn: Dispatch<SetStateAction<string>>
  sex: Sex | null
  setSex: Dispatch<SetStateAction<Sex | null>>
  familyId: number | null
  category: Category
  setCategory: Dispatch<SetStateAction<'' | Category>>
  familyCard: string | null
  emptyAntenatal: {
    client_marital_status: string
    client_religion: string
    client_education: string
    client_occupation: string
    kin_occupation: string
    kin_religion: string
    kin_education: string
    kin_age: string
  }
  antenatal: {
    client_marital_status: string
    client_religion: string
    client_education: string
    client_occupation: string
    kin_occupation: string
    kin_religion: string
    kin_education: string
    kin_age: string
  }
  setAnte: (
    key:
      | 'client_marital_status'
      | 'client_religion'
      | 'client_education'
      | 'client_occupation'
      | 'kin_occupation'
      | 'kin_religion'
      | 'kin_education'
      | 'kin_age',
  ) => (value: string) => void
  more: {
    email: string
    address: string
    town: string
    lga: string
    state: string
    kinName: string
    kinRelationship: string
    kinPhone: string
  }
  setMorePart: (
    key:
      'email' | 'address' | 'town' | 'lga' | 'state' | 'kinName' | 'kinRelationship' | 'kinPhone',
  ) => (value: string) => void
  client: SupabaseClient<any, 'public', 'public', any, any>
  staff: StaffMember
  emailWrong: 'Check the email.' | null
  kinPhoneWrong: 'Type an 11 digit phone number, like 08031234567.' | null
  files: ReadyFile[]
  setFiles: Dispatch<SetStateAction<ReadyFile[]>>
  busy: boolean
  problem: string | null
  save: (skipCheck?: boolean) => Promise<void>
  newFamily: boolean
}) {
  return (
    <div className={styles.card}>
      {/* The month the file was first opened, first, because files are
              entered a month at a time (request 211). */}
      <div className={styles.field}>
        <label htmlFor="old-month">Month first registered (optional)</label>
        <input
          id="old-month"
          className={styles.input}
          type="month"
          min="1950-01"
          max={new Date().toISOString().slice(0, 7)}
          value={month}
          onChange={(event) => setMonth(event.target.value)}
        />
        <small className={styles.muted}>
          Stays the same for the next file, until you change it.
        </small>
      </div>
      <div className={styles.field}>
        <label htmlFor="old-name">Full name</label>
        <input
          id="old-name"
          className={styles.input}
          maxLength={120}
          autoComplete="off"
          value={name}
          aria-invalid={tried && nameWrong ? 'true' : undefined}
          onChange={(event) => setName(event.target.value)}
        />
        {tried && nameWrong ? <small className={styles.error}>{nameWrong}</small> : null}
      </div>
      <div className={styles.field}>
        <label htmlFor="old-phone">Phone number (optional)</label>
        <input
          id="old-phone"
          className={styles.input}
          inputMode="tel"
          autoComplete="off"
          placeholder="08031234567"
          value={phone}
          aria-invalid={tried && phoneWrong ? 'true' : undefined}
          onChange={(event) => setPhone(event.target.value)}
        />
        {tried && phoneWrong ? <small className={styles.error}>{phoneWrong}</small> : null}
      </div>
      <div className={fileStyles.fields2}>
        <div className={styles.field}>
          <label htmlFor="old-born">Date of birth (optional)</label>
          <input
            id="old-born"
            type="date"
            className={styles.input}
            max={hospitalToday()}
            value={born}
            aria-invalid={bornWrong ? 'true' : undefined}
            onChange={(event) => setBorn(event.target.value)}
          />
          {bornWrong ? <small className={styles.error}>{bornWrong}</small> : null}
          {born && !bornWrong ? <small className={styles.hint}>Age: {ageFrom(born)}</small> : null}
        </div>
        <div className={styles.field}>
          <label>Sex (optional)</label>
          <div className={styles.segments} role="group" aria-label="Sex">
            {(['female', 'male'] as Sex[]).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={sex === value}
                onClick={() => setSex(sex === value ? null : value)}
              >
                {value === 'female' ? 'Female' : 'Male'}
              </button>
            ))}
          </div>
        </div>
      </div>
      {/* Joining a family that exists: the category can still change
              here, to register this person on their own. */}
      {familyId ? (
        <div className={styles.field}>
          <label>Patient category</label>
          <div className={styles.segments} role="group" aria-label="Patient category">
            {(
              [
                ['individual', 'Individual'],
                ['family', 'Family'],
                ['antenatal', 'Antenatal'],
              ] as [Category, string][]
            ).map(([value, words]) => (
              <button
                key={value}
                type="button"
                aria-pressed={category === value}
                onClick={() => setCategory(value)}
              >
                {words}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {familyCard ? (
        <p className={payStyles.familyNote}>
          Joining family <b>{familyCard}</b>. Choose another category to register this person on
          their own.
        </p>
      ) : null}
      {/* ===== The antenatal card's details, when Antenatal is chosen
              (request 227o) ===== */}
      {category === 'antenatal' ? (
        <AntenatalBox emptyAntenatal={emptyAntenatal} antenatal={antenatal} setAnte={setAnte} />
      ) : null}
      {/* ===== More details, folded (2026-11-16) ===== */}
      <MoreDetails
        more={more}
        setMorePart={setMorePart}
        client={client}
        staff={staff}
        tried={tried}
        emailWrong={emailWrong}
        kinPhoneWrong={kinPhoneWrong}
      />
      <div className={styles.field}>
        <span className={fileStyles.fieldTitle}>Old file (optional)</span>
        <FilePicker files={files} onChange={setFiles} disabled={busy} />
      </div>
      {problem ? <p className={styles.error}>{problem}</p> : null}
      <div className={styles.buttons}>
        <button
          className={`${styles.button} ${styles.primary}`}
          disabled={busy}
          onClick={() => save()}
        >
          {busy ? 'Saving…' : newFamily ? 'Save family and member' : 'Save patient'}
        </button>
      </div>
    </div>
  )
}
