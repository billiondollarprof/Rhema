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
 * Edit also gets the lock: the name, date of birth and sex are boxes until
 * they were edited 2 times (request 373, 2026-12-27), and the phone number for
 * 1 hour after registering (request 358). After that they are plain words.
 *
 * Never: ask for anything clinical here. This card is seen by the front
 * desk; the medical record has its own pages and stricter rules.
 *
 * Its pieces are in patient-form/ (request 363, 2026-12-23).
 */
'use client'
import { useState } from 'react'
import SearchSelect from '@/components/options/SearchSelect'
import OptionSelect from '@/components/options/OptionSelect'
import type { PickList } from '@/lib/options/options'
import Icon from '@/components/shell/Icon'
import styles from './patients.module.css'
import fileStyles from './files.module.css'
import payStyles from './payments/payments.module.css'
import PhoneNumbers from './PhoneNumbers'
import { ageFrom } from '@/lib/patients/age'
import type { DetailLock, OpenUntil } from '@/lib/patients/lock'
import { type PaymentMode } from '@/lib/lab/lab'
import {
  ANTENATAL_EDUCATION as EDUCATION,
  ANTENATAL_MARITAL as MARITAL,
  ANTENATAL_RELIGION as RELIGION,
  type Category,
  type PatientDetails,
  type Sex,
} from '@/lib/patients/patients'
import { type FormProps, EMPTY_DETAILS, tidy, check, readFee } from './patient-form/details'
import { PaymentPart } from './patient-form/PaymentPart'
import { hospitalToday } from '@/lib/time/serverTime'

// Kept reachable from here, so nobody who uses them had to change.
export { EMPTY_DETAILS, type CardFee } from './patient-form/details'

// Edit: what the person at the desk should know before typing.
function leftWords(lock: DetailLock): string {
  if (lock.left === 0)
    return 'The name, date of birth and sex were edited 2 times. They are locked.'
  const times = lock.left === 1 ? '1 more time' : '2 times'
  const words = `You can edit the name, date of birth and sex ${times}.`
  return lock.baby
    ? `${words} A doctor, nurse or matron adds the baby’s name on the medical record.`
    : words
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
        <span className={fileStyles.fieldTitle}>{label}</span>
        <p className={payStyles.fixed}>{value}</p>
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
        <p className={payStyles.familyNote}>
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
            {/* Edit: how many of the 2 edits are left (request 373). */}
            {lock ? <p className={styles.muted}>{leftWords(lock)}</p> : null}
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
                    max={hospitalToday()}
                    value={details.date_of_birth}
                    aria-invalid={shown.date_of_birth ? 'true' : undefined}
                    onChange={(event) => set('date_of_birth', event.target.value)}
                  />
                  {age ? <small className={styles.hint}>Age: {age}</small> : null}
                  {shown.date_of_birth ? (
                    <small className={styles.error}>{shown.date_of_birth}</small>
                  ) : null}
                </div>
              )}
              {lock && !lock.sex ? (
                fixed('Sex', initial.sex === 'female' ? 'Female' : 'Male')
              ) : (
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
              )}
              {hideCategory ? null : (
                <div className={styles.field}>
                  <label>Patient category</label>
                  {inFamilyForm && details.category === 'family' && !changingCategory ? (
                    <div className={payStyles.familyCategory}>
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
                        className={payStyles.linkButton}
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
        <p className={payStyles.familyNote}>The family card covers this member. No card fee.</p>
      ) : null}
      {(withPayment && !covered) || feeNeededNow ? (
        <PaymentPart
          feeNeededNow={feeNeededNow}
          familyPaid={familyPaid}
          details={details}
          fee={fee}
          shown={shown}
          setFee={setFee}
          cardFee={cardFee}
          mode={mode}
          setMode={setMode}
        />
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
