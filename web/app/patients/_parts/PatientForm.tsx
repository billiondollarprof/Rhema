/*
 * app/patients/_parts/PatientForm.tsx: the patient's registration card, as
 * a form. Used by Register and by Edit, so both always ask the same things.
 *
 * Why: the RHEMA demo's form, in its three sections: Patient (name, date of
 * birth with the age shown under it, sex, category), Contact and address,
 * and Next of kin. Register also shows Payment, the card fee (request 141,
 * Anthony, 2026-11-04: "registration is like they are buying card... they
 * used to pay some amount of money"; "fee can be left empty"). Edit does
 * not: a later payment is taken on the patient's page.
 *
 * Checks before saving: a name, a date of birth (not in the future), sex,
 * and phone numbers written as 11 digits starting with 0 (spaces, dashes
 * and +234 are tidied up automatically).
 *
 * Edit also gets the lock (request 358, 2026-12-22): the name, date of birth
 * and phone number are boxes for 1 hour after registering, then plain words.
 *
 * Never: ask for anything clinical here. This card is seen by the front
 * desk; the medical record has its own pages and stricter rules.
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import SearchSelect from '@/components/options/SearchSelect'
import OptionSelect from '@/components/options/OptionSelect'
import type { PickList } from '@/lib/options/options'
import Icon from '@/components/shell/Icon'
import styles from './patients.module.css'
import PhoneNumbers from './PhoneNumbers'
import { ageFrom } from '@/lib/patients/age'
import type { DetailLock, OpenUntil } from '@/lib/patients/lock'
import { PAYMENT_MODES, type PaymentMode } from '@/lib/lab/lab'
import {
  ANTENATAL_EDUCATION as EDUCATION,
  ANTENATAL_MARITAL as MARITAL,
  ANTENATAL_RELIGION as RELIGION,
  cleanPhone,
  phoneLooksRight,
  type Category,
  type PatientDetails,
  type Sex,
} from '@/lib/patients/patients'

// ===== 1. Empty form, and what the form holds while typing =====
export const EMPTY_DETAILS: PatientDetails = {
  full_name: '',
  date_of_birth: '',
  sex: 'female',
  category: 'individual',
  phone: null,
  email: null,
  address: null,
  town: null,
  lga: null,
  state: null,
  country: 'Nigeria',
  next_of_kin_name: null,
  next_of_kin_relationship: null,
  next_of_kin_phone: null,
  marital_status: null,
  religion: null,
  education_level: null,
  occupation: null,
  next_of_kin_occupation: null,
  next_of_kin_religion: null,
  next_of_kin_education_level: null,
  next_of_kin_age: null,
  family_id: null,
}

// The card fee typed at registration. Null when the fee was left empty.
export type CardFee = { amount: number; mode: PaymentMode } | null

type FormProps = {
  initial: PatientDetails
  saveLabel: string
  busy: boolean
  problem: string | null
  // Register only: show the Payment section.
  withPayment?: boolean
  // Adding a family member (request 160): what the family already paid,
  // shown above the payment, which stays optional.
  familyPaid?: { key: string; label: string; amount: string; detail: string }[]
  // Edit patient (request 160, his answer 2026-11-09: "Yes if changed to
  // individual"): when this answers true for what is on the form, the
  // Payment section shows and the card fee must be paid before saving.
  feeRequiredIf?: (details: PatientDetails) => boolean
  // The card fee from the price list for a kind of patient (Individual,
  // Family, Antenatal), offered with a "Use it" button (2026-11-16). Never
  // filled in by itself: the fee is optional.
  cardFeeFor?: (category: string) => number | undefined
  // Adding a member to a family (request 165, 2026-11-09): the family's
  // card number. The category shows as that family, with Change category.
  // Changing it to Individual or Antenatal starts a fresh registration
  // (contact, address and next of kin cleared), still linked to the family.
  familyCard?: string | null
  onSave: (details: PatientDetails, fee: CardFee) => void
  // Register (request 228b, 2026-11-20): the category is chosen in a drop
  // down above the form, so the form does not ask it again.
  hideCategory?: boolean
  // A member added to a family that is already registered: the family's
  // card covers them, so no card fee is asked (Anthony, 2026-11-20: "The
  // card for the family covers everybody in that family").
  familyCovers?: boolean
  // For the drop downs (town, local government, State, relationship):
  // picked, not typed (Anthony, 2026-11-16). Without them, plain boxes.
  client?: SupabaseClient
  staffId?: string
  // Edit only (request 358): which details can still be corrected, and whose
  // numbers to show.
  lock?: DetailLock
  patientId?: number
}

// "7,500" and "7500.50" read as numbers; empty reads as nothing (null);
// anything else reads as NaN, which the check below refuses.
function readFee(typed: string): number | null {
  const plain = typed.replace(/[,\s]/g, '')
  if (!plain) return null
  const value = Number(plain)
  return Number.isFinite(value) ? Math.round(value * 100) / 100 : NaN
}

// Text fields are kept as typed; empty ones are saved as nothing (null).
function tidy(details: PatientDetails): PatientDetails {
  const blankToNull = (value: string | null) => (value && value.trim() ? value.trim() : null)
  return {
    ...details,
    full_name: details.full_name.trim().replace(/\s+/g, ' '),
    phone: details.phone ? cleanPhone(details.phone) || null : null,
    next_of_kin_phone: details.next_of_kin_phone
      ? cleanPhone(details.next_of_kin_phone) || null
      : null,
    email: blankToNull(details.email),
    address: blankToNull(details.address),
    town: blankToNull(details.town),
    lga: blankToNull(details.lga),
    state: blankToNull(details.state),
    country: blankToNull(details.country) ?? 'Nigeria',
    next_of_kin_name: blankToNull(details.next_of_kin_name),
    next_of_kin_relationship: blankToNull(details.next_of_kin_relationship),
    // The antenatal details: kept only for an antenatal patient (227g).
    ...(details.category === 'antenatal'
      ? {
          marital_status: blankToNull(details.marital_status ?? null),
          religion: blankToNull(details.religion ?? null),
          education_level: blankToNull(details.education_level ?? null),
          occupation: blankToNull(details.occupation ?? null),
          next_of_kin_occupation: blankToNull(details.next_of_kin_occupation ?? null),
          next_of_kin_religion: blankToNull(details.next_of_kin_religion ?? null),
          next_of_kin_education_level: blankToNull(details.next_of_kin_education_level ?? null),
          next_of_kin_age: details.next_of_kin_age ?? null,
        }
      : {
          marital_status: null,
          religion: null,
          education_level: null,
          occupation: null,
          next_of_kin_occupation: null,
          next_of_kin_religion: null,
          next_of_kin_education_level: null,
          next_of_kin_age: null,
        }),
  }
}

// ===== 1b. The antenatal card's answers: lib/patients (request 227g) =====

// What is wrong, field by field, in words. Empty when all is well.
function check(details: PatientDetails): Record<string, string> {
  const wrong: Record<string, string> = {}
  if (details.full_name.length < 2) wrong.full_name = 'Type the patient’s full name.'
  if (!details.date_of_birth) wrong.date_of_birth = 'Choose the date of birth.'
  else if (new Date(details.date_of_birth) > new Date())
    wrong.date_of_birth = 'The date of birth cannot be in the future.'
  if (details.phone && !phoneLooksRight(details.phone))
    wrong.phone = 'Type 11 digits, like 0803 555 0126.'
  if (details.next_of_kin_phone && !phoneLooksRight(details.next_of_kin_phone))
    wrong.next_of_kin_phone = 'Type 11 digits, like 0803 555 0126.'
  if (details.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(details.email))
    wrong.email = 'This email does not look right.'
  return wrong
}

// ===== 2. The form =====
export default function PatientForm({
  initial,
  saveLabel,
  busy,
  problem,
  withPayment = false,
  familyPaid,
  feeRequiredIf,
  cardFeeFor,
  familyCard,
  onSave,
  hideCategory = false,
  familyCovers = false,
  client,
  staffId,
  lock,
  patientId,
}: FormProps) {
  const [details, setDetails] = useState<PatientDetails>(initial)
  // Family member form: whether Change category was tapped.
  const [changingCategory, setChangingCategory] = useState(false)
  const inFamilyForm = familyCard !== undefined && initial.family_id !== null

  // The shared family details that a new category clears (request 165).
  const SHARED: (keyof PatientDetails)[] = [
    'phone',
    'email',
    'address',
    'town',
    'lga',
    'state',
    'country',
    'next_of_kin_name',
    'next_of_kin_relationship',
    'next_of_kin_phone',
  ]
  function chooseCategory(value: Category) {
    setDetails((now) => {
      const next = { ...now, category: value }
      for (const key of SHARED) {
        // Back to Family: the family's details again. Anything else: empty.
        ;(next as Record<string, unknown>)[key] =
          value === 'family' ? initial[key] : EMPTY_DETAILS[key]
      }
      return next
    })
    if (value === 'family') setChangingCategory(false)
  }
  const [shown, setShown] = useState<Record<string, string>>({})
  const [fee, setFee] = useState('')
  const [mode, setMode] = useState<PaymentMode>('cash')

  // Whether the card fee must be paid now, for what is on the form.
  const feeNeededNow = feeRequiredIf?.(details) ?? false
  const cardFee = cardFeeFor?.(details.category)
  // Covered by the family's card: no Payment section at all.
  const covered = familyCovers && details.category === 'family'

  function set<K extends keyof PatientDetails>(key: K, value: PatientDetails[K]) {
    setDetails((now) => ({ ...now, [key]: value }))
  }

  function save() {
    const ready = tidy(details)
    const wrong = check(ready)
    const feeNeeded = feeRequiredIf?.(details) ?? false
    const amount = (withPayment && !covered) || feeNeeded ? readFee(fee) : null
    if (feeNeeded && amount === null)
      wrong.fee = 'A patient of their own pays the card fee. Type it in naira, like 2,000.'
    else if (amount !== null && !(amount > 0 && amount < 100000000))
      wrong.fee = 'Type the card fee in naira, like 2,000, or leave it empty.'
    setShown(wrong)
    if (Object.keys(wrong).length === 0) onSave(ready, amount ? { amount, mode } : null)
    else document.getElementById(`field-${Object.keys(wrong)[0]}`)?.focus()
  }

  // One text field with its label and, if any, what is wrong with it.
  function text(key: keyof PatientDetails, label: string, placeholder = '', type = 'text') {
    return (
      <div className={styles.field}>
        <label htmlFor={`field-${key}`}>{label}</label>
        <input
          id={`field-${key}`}
          className={styles.input}
          type={type}
          inputMode={type === 'tel' ? 'tel' : type === 'email' ? 'email' : undefined}
          placeholder={placeholder}
          value={(details[key] as string | null) ?? ''}
          aria-invalid={shown[key] ? 'true' : undefined}
          onChange={(event) => set(key, event.target.value as never)}
        />
        {key === 'full_name' ? openUntil(lock?.name) : null}
        {key === 'phone' ? openUntil(lock?.phone) : null}
        {shown[key] ? <small className={styles.error}>{shown[key]}</small> : null}
      </div>
    )
  }

  // Under a box that will lock: until when it can be corrected.
  function openUntil(when: OpenUntil | undefined) {
    if (!(when instanceof Date)) return null
    return (
      <small className={styles.hint}>
        Can be corrected until{' '}
        {when.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
      </small>
    )
  }

  // A locked detail: plain words, no box.
  function fixed(label: string, value: string) {
    return (
      <div className={styles.field}>
        <span className={styles.fieldTitle}>{label}</span>
        <p className={styles.fixed}>{value}</p>
      </div>
    )
  }

  // A drop down with "Other", for the repeated answers.
  function pick(key: keyof PatientDetails, label: string, list: PickList, placeholder: string) {
    if (!client || !staffId) return text(key, label)
    return (
      <div className={styles.field}>
        <label htmlFor={`field-${key}`}>{label}</label>
        <OptionSelect
          client={client}
          staffId={staffId}
          list={list}
          id={`field-${key}`}
          value={(details[key] as string | null) ?? ''}
          onChange={(value) => set(key, value as never)}
          placeholder={placeholder}
          otherLabel={`Type the ${label.toLowerCase()}`}
        />
        {shown[key] ? <small className={styles.error}>{shown[key]}</small> : null}
      </div>
    )
  }

  // A drop down of usual answers, with Other to type any (request 227g).
  // allowOther false: only these answers (marital status, which the
  // antenatal booking keeps to the five on the card).
  function choose(key: keyof PatientDetails, label: string, answers: string[], allowOther = true) {
    return (
      <div className={styles.field}>
        <label htmlFor={`field-${key}`}>{label}</label>
        <SearchSelect
          id={`field-${key}`}
          value={(details[key] as string | null) ?? ''}
          placeholder="Choose"
          options={answers.map((answer) => ({ value: answer, label: answer }))}
          onChange={(value) => set(key, value as never)}
          onOther={allowOther ? (typed) => typed && set(key, typed as never) : undefined}
        />
      </div>
    )
  }

  const age = details.date_of_birth ? ageFrom(details.date_of_birth) : ''
  const antenatal = details.category === 'antenatal'

  return (
    <div className={styles.page}>
      {/* Adding to a family: what was filled in, or that it starts fresh. */}
      {inFamilyForm ? (
        <p className={styles.familyNote}>
          {details.category === 'family'
            ? 'Contact, address and next of kin are filled in from the family. Change anything that is different for this member.'
            : `A fresh registration with its own card. This patient stays linked to family ${familyCard ?? ''}.`}
        </p>
      ) : null}
      <div className={`${styles.twoColumns} ${styles.stack}`}>
        <div className={styles.stack}>
          {/* ===== 3. Patient ===== */}
          <section className={styles.card}>
            <div className={styles.sectionHead}>
              <i>
                <Icon name="reg" />
              </i>
              <div>
                <b>Patient</b>
                <small>Who are we registering?</small>
              </div>
            </div>
            <div className={styles.fields}>
              {lock && !lock.name
                ? fixed('Full name', initial.full_name)
                : text('full_name', 'Full name', 'e.g. Chidinma Okafor')}
              {lock && !lock.birth ? (
                fixed(
                  'Date of birth',
                  `${new Date(`${initial.date_of_birth}T00:00:00`).toLocaleDateString('en-GB')} · ${age}`,
                )
              ) : (
                <div className={styles.field}>
                  <label htmlFor="field-date_of_birth">Date of birth</label>
                  <input
                    id="field-date_of_birth"
                    className={styles.input}
                    type="date"
                    max={new Date().toISOString().slice(0, 10)}
                    value={details.date_of_birth}
                    aria-invalid={shown.date_of_birth ? 'true' : undefined}
                    onChange={(event) => set('date_of_birth', event.target.value)}
                  />
                  {age ? <small className={styles.hint}>Age: {age}</small> : null}
                  {openUntil(lock?.birth)}
                  {shown.date_of_birth ? (
                    <small className={styles.error}>{shown.date_of_birth}</small>
                  ) : null}
                </div>
              )}
              <div className={styles.field}>
                <label>Sex</label>
                <div className={styles.segments} role="group" aria-label="Sex">
                  {(['female', 'male'] as Sex[]).map((value) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={details.sex === value}
                      onClick={() => set('sex', value)}
                    >
                      {value === 'female' ? 'Female' : 'Male'}
                    </button>
                  ))}
                </div>
              </div>
              {hideCategory ? null : (
                <div className={styles.field}>
                  <label>Patient category</label>
                  {inFamilyForm && details.category === 'family' && !changingCategory ? (
                    <div className={styles.familyCategory}>
                      <span>
                        Family <b>{familyCard ?? ''}</b>
                      </span>
                      <button
                        type="button"
                        className={styles.button}
                        onClick={() => setChangingCategory(true)}
                      >
                        Change category
                      </button>
                    </div>
                  ) : inFamilyForm ? (
                    <>
                      <div className={styles.segments} role="group" aria-label="Patient category">
                        {(['individual', 'antenatal'] as Category[]).map((value) => (
                          <button
                            key={value}
                            type="button"
                            aria-pressed={details.category === value}
                            onClick={() => chooseCategory(value)}
                          >
                            {value[0].toUpperCase() + value.slice(1)}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        className={styles.linkButton}
                        onClick={() => chooseCategory('family')}
                      >
                        Keep in the family
                      </button>
                    </>
                  ) : (
                    <div className={styles.segments} role="group" aria-label="Patient category">
                      {(['individual', 'family', 'antenatal'] as Category[]).map((value) => (
                        <button
                          key={value}
                          type="button"
                          aria-pressed={details.category === value}
                          onClick={() => set('category', value)}
                        >
                          {value[0].toUpperCase() + value.slice(1)}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* ===== 3b. The antenatal card's details (request 227g): shown
              once Antenatal is chosen, right under the biodata (2026-11-19) ===== */}
          {antenatal ? (
            <section className={styles.card}>
              <div className={styles.sectionHead}>
                <i>
                  <Icon name="users" />
                </i>
                <div>
                  <b>Antenatal details</b>
                  <small>From the antenatal card.</small>
                </div>
              </div>
              <div className={styles.fields}>
                {choose('marital_status', 'Marital status', MARITAL, false)}
                {choose('religion', 'Religion', RELIGION)}
                {choose('education_level', 'Level of education', EDUCATION)}
                {text('occupation', 'Occupation', 'e.g. Trader')}
              </div>
            </section>
          ) : null}
          {/* ===== 4. Contact and address ===== */}
          <section className={styles.card}>
            <div className={styles.sectionHead}>
              <i>
                <Icon name="msg" />
              </i>
              <div>
                <b>Contact and address</b>
                <small>How do we reach the patient?</small>
              </div>
            </div>
            <div className={styles.fields}>
              {lock && !lock.phone
                ? null
                : text('phone', 'Phone / WhatsApp number', '0803 555 0126', 'tel')}
              {/* Edit, once there is a number: the numbers, and Add a number. */}
              {lock && lock.phone !== 'empty' && client && patientId ? (
                <PhoneNumbers
                  client={client}
                  patientId={patientId}
                  main={initial.phone}
                  showMain={!lock.phone}
                  onMain={(phone) => set('phone', phone)}
                />
              ) : null}
              {text('email', 'Email (optional)', 'name@example.com', 'email')}
              {text('address', 'Address', 'House number and street')}
              {pick('town', 'Town / City', 'town', 'Choose the town')}
              {pick('lga', 'Local government (LGA)', 'lga', 'Choose the LGA')}
              {pick('state', 'State', 'state', 'Choose the State')}
              {text('country', 'Country')}
            </div>
          </section>
        </div>

        {/* ===== 5. Next of kin ===== */}
        <section className={styles.card}>
          <div className={styles.sectionHead}>
            <i>
              <Icon name="users" />
            </i>
            <div>
              <b>Next of kin</b>
              <small>Who should we contact in an emergency?</small>
            </div>
          </div>
          <div className={styles.fields}>
            {text('next_of_kin_name', 'Full name', 'e.g. Ngozi Okoro')}
            {pick(
              'next_of_kin_relationship',
              'Relationship',
              'relationship',
              'Choose the relationship',
            )}
            {text('next_of_kin_phone', 'Phone / WhatsApp number', '', 'tel')}
            {/* The antenatal card also asks these of the next of kin. */}
            {antenatal ? (
              <>
                {text('next_of_kin_occupation', 'Occupation', 'e.g. Trader')}
                {choose('next_of_kin_religion', 'Religion', RELIGION)}
                {choose('next_of_kin_education_level', 'Level of education', EDUCATION)}
                <div className={styles.field}>
                  <label htmlFor="field-next_of_kin_age">Age</label>
                  <input
                    id="field-next_of_kin_age"
                    className={styles.input}
                    inputMode="numeric"
                    placeholder="e.g. 40"
                    value={details.next_of_kin_age ?? ''}
                    onChange={(event) => {
                      const digits = event.target.value.replace(/\D/g, '').slice(0, 3)
                      set('next_of_kin_age', (digits ? Number(digits) : null) as never)
                    }}
                  />
                </div>
              </>
            ) : null}
          </div>
        </section>
      </div>

      {/* ===== 6. Payment: the card fee (Register only) ===== */}
      {covered && !feeNeededNow ? (
        <p className={styles.familyNote}>The family card covers this member. No card fee.</p>
      ) : null}
      {(withPayment && !covered) || feeNeededNow ? (
        <section className={styles.card}>
          <div className={styles.sectionHead}>
            <i>
              <Icon name="file" />
            </i>
            <div>
              <b>Payment</b>
              <small>
                {feeNeededNow
                  ? 'Leaving the family for a card of their own: the card fee is paid now.'
                  : familyPaid && details.category === 'family'
                    ? 'This family has paid before. Add a payment only if they are paying more now.'
                    : 'The card fee, if the patient is paying now.'}
              </small>
            </div>
          </div>
          {familyPaid && details.category === 'family' ? (
            <div className={styles.familyPaid}>
              <span className={styles.fieldTitle}>Already paid by this family</span>
              {familyPaid.length === 0 ? (
                <small>Nothing yet.</small>
              ) : (
                <ul>
                  {familyPaid.map((item) => (
                    <li key={item.key}>
                      <span>
                        {item.label}
                        <small>{item.detail}</small>
                      </span>
                      <b>{item.amount}</b>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
          <div className={styles.fields}>
            <div className={styles.field}>
              <label htmlFor="field-fee">
                {feeNeededNow
                  ? 'Card fee'
                  : familyPaid && details.category === 'family'
                    ? 'Add a payment (optional)'
                    : 'Card fee (optional)'}
              </label>
              <div className={styles.money}>
                <span aria-hidden="true">₦</span>
                <input
                  id="field-fee"
                  className={styles.input}
                  inputMode="decimal"
                  placeholder="0"
                  value={fee}
                  aria-invalid={shown.fee ? 'true' : undefined}
                  onChange={(event) => setFee(event.target.value.replace(/[^\d.,\s]/g, ''))}
                />
              </div>
              {shown.fee ? <small className={styles.error}>{shown.fee}</small> : null}
              {cardFee && !(familyPaid && details.category === 'family' && !feeNeededNow) ? (
                <button
                  type="button"
                  className={styles.useFee}
                  onClick={() => setFee(String(cardFee))}
                >
                  Card fee on the price list: ₦{cardFee.toLocaleString('en-GB')}. Use it
                </button>
              ) : null}
            </div>
            <div className={styles.field}>
              <span className={styles.fieldTitle}>Paid by</span>
              <div className={styles.segments} role="group" aria-label="Paid by">
                {PAYMENT_MODES.map(([value, words]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={mode === value}
                    onClick={() => setMode(value)}
                  >
                    {words}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {/* ===== 7. Save ===== */}
      {problem ? <p className={styles.error}>{problem}</p> : null}
      <div className={styles.buttons}>
        <button className={`${styles.button} ${styles.primary}`} disabled={busy} onClick={save}>
          {busy ? 'Saving…' : saveLabel}
        </button>
      </div>
    </div>
  )
}
