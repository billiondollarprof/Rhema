/*
 * app/patients/register/page.tsx: Register patient.
 *
 * Why: the demo's registration. In order:
 *   1. the front desk fills in the card (PatientForm);
 *   2. before saving, the database is asked whether a patient with the same
 *      name and date of birth already exists. If so, the front desk sees
 *      them and can open that patient instead (Anthony, 2026-10-29: "reuse
 *      this patient's information since it's already there"), or register
 *      a new patient anyway when it really is somebody else;
 *   3. once saved, the card fee, if one was typed, is recorded as a payment
 *      with its receipt (request 141; the fee may be left empty);
 *   4. the new RMC number shows, with Send to room.
 *
 * Category first (request 228b, 2026-11-20): a drop down at the top,
 * Individual, Family or Antenatal, before anything else is filled in.
 *
 * Family: the Family details card (family name, phone, address), then Add
 * family member opens the member's own form with the family's address in
 * it. Save registers the family and that first member together, so a
 * family is never empty. More members join with ?family=12 (from Add
 * family member after saving, or on a member's page); the family's card
 * covers them, so no card fee is asked.
 *
 * Never: register silently over a possible duplicate. Two numbers for one
 * person splits their history.
 *
 * Its pieces are in _parts/ (request 363, 2026-12-23).
 */
'use client'

import Link from 'next/link'
import { Suspense, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import AppShell from '@/components/shell/AppShell'
import Icon from '@/components/shell/Icon'
import PatientForm, { EMPTY_DETAILS, type CardFee } from '../_parts/PatientForm'
import FamilyDetailsForm, { checkFamily, tidyFamily } from '../_parts/FamilyDetailsForm'
import styles from '../_parts/patients.module.css'
import fileStyles from '../_parts/files.module.css'
import payStyles from '../_parts/payments/payments.module.css'
import {
  EMPTY_FAMILY,
  familyNumber,
  findPossibleDuplicates,
  loadFamily,
  registerFamily,
  registerPatient,
  type Category,
  type Family,
  type FamilyDetails,
  startFamily,
  type PatientCard,
  type PatientDetails,
  type PatientResult,
} from '@/lib/patients/patients'
import { naira } from '@/lib/lab/lab'
import { takePayment } from '@/lib/payments/payments'
import { useRightPage } from '@/lib/auth/routes'
import { useAuth } from '@/lib/auth/session'
import { cardPriceFor, loadPrices, type Price } from '@/lib/prices/prices'
import { useFamilyStart } from './_parts/useFamilyStart'
import { MaybeSame } from './_parts/MaybeSame'
import { Registered } from './_parts/Registered'
import { SavedOffline } from './_parts/SavedOffline'

function RegisterPatient() {
  const auth = useAuth()
  useRightPage(auth.status, '/patients/register/')
  const router = useRouter()
  const { client, staff } = auth
  // Adding a member to a family: the family comes from the address.
  const familyId = Number(useSearchParams().get('family')) || null
  const [familyCard, setFamilyCard] = useState<string | null>(null)
  const [joining, setJoining] = useState(false)
  // The name of a patient saved on this device while the network was down.
  const [queued, setQueued] = useState<string | null>(null)

  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [waiting, setWaiting] = useState<{ details: PatientDetails; fee: CardFee } | null>(null)
  // The card fee: what was typed, and whether it was saved.
  const [fee, setFee] = useState<CardFee>(null)
  const [feeSaved, setFeeSaved] = useState(false)
  const [paying, setPaying] = useState(false)
  const [matches, setMatches] = useState<PatientResult[]>([])
  const [saved, setSaved] = useState<PatientCard | null>(null)
  const [sending, setSending] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [formKey, setFormKey] = useState(0)

  // ===== 0b. The category, chosen first (request 228b) =====
  // Empty until chosen. Adding to a family that exists: always Family.
  const [category, setCategory] = useState<Category | ''>(familyId ? 'family' : '')
  // A new family: its details, what is wrong with them, whether the first
  // member's form is open, and the family once saved.
  const [family, setFamily] = useState<FamilyDetails>(EMPTY_FAMILY)
  const [familyShown, setFamilyShown] = useState<Record<string, string>>({})
  const [addingMember, setAddingMember] = useState(false)
  const [savedFamily, setSavedFamily] = useState<Family | null>(null)
  const newFamily = !familyId && category === 'family'

  // Start again with nothing chosen (Register another patient).
  function startOver() {
    setCategory('')
    setFamily(EMPTY_FAMILY)
    setFamilyShown({})
    setAddingMember(false)
    setSavedFamily(null)
  }

  // The card fee on the price list, offered under the fee box (2026-11-16).
  // The card fees on the price list, by kind of patient (2026-11-16).
  const [cardPrices, setCardPrices] = useState<Price[]>([])
  useEffect(() => {
    if (!client) return
    let current = true
    loadPrices(client).then((found) => {
      if (current && found) setCardPrices(found)
    })
    return () => {
      current = false
    }
  }, [client])

  // The family's card number, to show while adding members.
  useEffect(() => {
    if (!client || !familyId) return
    let current = true
    familyNumber(client, familyId).then((found) => {
      if (current) setFamilyCard(found)
    })
    return () => {
      current = false
    }
  }, [client, familyId])

  // ===== 0a. Adding to a family: start from the family's own details =====
  // Anthony, 2026-11-09 (request 160): "the contact that you've already
  // filled before should be a family contact... next of kin, you don't have
  // to fill it again... the next family member should inherit most of
  // those data... Let the front desk be the decider." So the first member's
  // contact, address and next of kin fill the form; the biodata starts
  // empty; everything stays editable. The family's payments show above an
  // optional new payment.
  const familyStart = useFamilyStart(client, familyId, formKey)

  if (auth.status !== 'ready' || !client || !staff) return null

  // Only the Front Desk registers patients (Anthony, 2026-11-10).
  if (staff.role !== 'front_desk') {
    return (
      <AppShell>
        <div className={styles.page}>
          <p className={styles.muted}>Only the Front Desk registers patients.</p>
          <Link className={styles.button} href="/patients/">
            Find patient
          </Link>
        </div>
      </AppShell>
    )
  }

  // ===== 0. Add family member: start the family (once), then a fresh form =====
  async function addMember(patientId: number) {
    if (!client) return
    setJoining(true)
    const family = await startFamily(client, patientId)
    setJoining(false)
    if (!family) {
      setProblem('The family could not be started. Check the network and try again.')
      return
    }
    setSaved(null)
    setSentTo(null)
    setFee(null)
    setFormKey((key) => key + 1)
    router.push(`/patients/register/?family=${family}`)
  }

  // ===== 1. Save, but look for the same patient first =====
  // ===== 1a. Record the card fee for a saved patient =====
  async function payFee(patientId: number, cardFee: CardFee) {
    if (!client || !cardFee) return
    setPaying(true)
    const answer = await takePayment(
      client,
      patientId,
      'registration_card',
      [{ label: 'Registration card', amount: cardFee.amount }],
      cardFee.mode,
    )
    setPaying(false)
    setFeeSaved(typeof answer === 'number')
  }

  async function save(details: PatientDetails, cardFee: CardFee, skipCheck = false) {
    if (!client || !staff) return
    setBusy(true)
    setProblem(null)
    if (!skipCheck) {
      const found = await findPossibleDuplicates(client, details.full_name, details.date_of_birth)
      if (found.length > 0) {
        setBusy(false)
        setWaiting({ details, fee: cardFee })
        setMatches(found)
        return
      }
    }
    // A new family: the family and this first member, saved together.
    const result = newFamily
      ? await registerFamily(client, tidyFamily(family), details, staff.id)
      : await registerPatient(client, details, staff.id)
    setBusy(false)
    setWaiting(null)
    setMatches([])
    setFee(cardFee)
    setFeeSaved(false)
    // No network: it waits on this device (a new family too, request 230d).
    if ('queued' in result && result.queued)
      setQueued(
        newFamily ? `${family.name.trim()} family · ${details.full_name}` : details.full_name,
      )
    else if (result.problem) setProblem(result.problem)
    else {
      setSaved(result.patient)
      const newFamilyId = 'familyId' in result ? (result.familyId as number | null) : null
      if (newFamilyId) {
        const found = await loadFamily(client, newFamilyId)
        setSavedFamily(found)
        setFamilyCard(found?.family_number ?? null)
      }
      if (result.patient) await payFee(result.patient.id, cardFee)
    }
  }

  // ===== 1c. A new family: the family name must be there before saving =====
  function saveFamilyAndMember(details: PatientDetails, cardFee: CardFee) {
    const wrong = checkFamily(family)
    setFamilyShown(wrong)
    if (Object.keys(wrong).length > 0) {
      setProblem('Fill in the family details first.')
      document.getElementById(`family-${Object.keys(wrong)[0]}`)?.focus()
      return
    }
    void save(details, cardFee)
  }

  // ===== 1b. No network: saved on this device, sent later =====
  if (queued) {
    return (
      <AppShell>
        <SavedOffline queued={queued} fee={fee} setQueued={setQueued} setFormKey={setFormKey} />
      </AppShell>
    )
  }

  // ===== 2. After saving: the number, then Send to room =====
  if (saved) {
    return (
      <AppShell>
        <Registered
          savedFamily={savedFamily}
          saved={saved}
          familyCard={familyCard}
          fee={fee}
          paying={paying}
          feeSaved={feeSaved}
          payFee={payFee}
          problem={problem}
          sentTo={sentTo}
          sending={sending}
          client={client}
          staff={staff}
          setSending={setSending}
          setSentTo={setSentTo}
          joining={joining}
          addMember={addMember}
          setSaved={setSaved}
          setFee={setFee}
          setFormKey={setFormKey}
          startOver={startOver}
          familyId={familyId}
          router={router}
        />
      </AppShell>
    )
  }

  return (
    <AppShell>
      <div className={styles.page}>
        <div className={styles.head}>
          <h2>Register patient</h2>
          <div className={styles.buttons}>
            <Link className={`${styles.button} ${styles.oldFile}`} href="/patients/old-file/">
              <Icon name="file" size={16} /> Register from old file
            </Link>
            <Link
              className={`${styles.button} ${styles.oldFile} ${styles.findPatient}`}
              href="/patients/"
            >
              <Icon name="find" size={16} /> Find patient
            </Link>
          </div>
        </div>

        {/* ===== 3. A patient with the same name and date of birth ===== */}
        {waiting && matches.length > 0 ? (
          <MaybeSame matches={matches} router={router} busy={busy} save={save} waiting={waiting} />
        ) : null}

        {familyId ? (
          <div className={fileStyles.familyBanner}>
            <Icon name="users" size={18} />
            <span>
              Adding to family <b>{familyCard ?? '…'}</b>
            </span>
          </div>
        ) : null}

        {/* ===== 4. The category, before anything else (request 228b) ===== */}
        {!familyId ? (
          <div className={`${styles.field} ${styles.categoryPick}`}>
            <label htmlFor="register-category">Category</label>
            <select
              id="register-category"
              className={styles.input}
              value={category}
              onChange={(event) => {
                setCategory(event.target.value as Category | '')
                setProblem(null)
                setAddingMember(false)
              }}
            >
              <option value="">Select category</option>
              <option value="individual">Individual</option>
              <option value="family">Family</option>
              <option value="antenatal">Antenatal</option>
            </select>
          </div>
        ) : null}

        {/* ===== 5. A new family: its details, then its first member ===== */}
        {newFamily ? (
          <>
            <FamilyDetailsForm
              value={family}
              onChange={(next) => {
                setFamily(next)
                setFamilyShown({})
              }}
              shown={familyShown}
              client={client}
              staffId={staff.id}
            />
            {!addingMember ? (
              <>
                <p className={payStyles.familyNote}>A family needs at least one member.</p>
                {problem ? <p className={styles.error}>{problem}</p> : null}
                <div className={styles.buttons}>
                  <button
                    className={`${styles.button} ${styles.familyButton}`}
                    onClick={() => {
                      const wrong = checkFamily(family)
                      setFamilyShown(wrong)
                      if (Object.keys(wrong).length > 0) {
                        document.getElementById(`family-${Object.keys(wrong)[0]}`)?.focus()
                        return
                      }
                      setProblem(null)
                      setAddingMember(true)
                    }}
                  >
                    <Icon name="users" size={16} /> Add family member
                  </button>
                </div>
              </>
            ) : (
              <div className={fileStyles.familyBanner}>
                <Icon name="users" size={18} />
                <span>
                  First member of the <b>{family.name.trim()}</b> family
                </span>
              </div>
            )}
          </>
        ) : null}

        {/* A family member's form waits for the family's details, so it
            starts filled in rather than filling while somebody types. */}
        {!category || (newFamily && !addingMember) ? null : familyId && !familyStart ? (
          <p className={styles.muted}>Loading the family…</p>
        ) : newFamily ? (
          <PatientForm
            client={client}
            staffId={staff?.id}
            key={`${formKey}-new-family`}
            initial={{
              ...EMPTY_DETAILS,
              category: 'family',
              address: family.address,
              town: family.town,
              lga: family.lga,
              state: family.state,
              country: family.country,
            }}
            saveLabel="Save family and member"
            busy={busy}
            problem={problem}
            withPayment
            hideCategory
            cardFeeFor={(kind) => cardPriceFor(cardPrices, kind)}
            onSave={(details, cardFee) => saveFamilyAndMember(details, cardFee)}
          />
        ) : !familyId ? (
          <PatientForm
            client={client}
            staffId={staff?.id}
            key={`${formKey}-${category}`}
            initial={{ ...EMPTY_DETAILS, category }}
            saveLabel="Save patient"
            busy={busy}
            problem={problem}
            withPayment
            hideCategory
            cardFeeFor={(kind) => cardPriceFor(cardPrices, kind)}
            onSave={(details, cardFee) => save(details, cardFee)}
          />
        ) : (
          <PatientForm
            client={client}
            staffId={staff?.id}
            key={`${formKey}-${familyId ?? 'none'}-${familyStart ? 'family' : 'new'}`}
            initial={familyId && familyStart ? familyStart.details : EMPTY_DETAILS}
            saveLabel="Save patient"
            busy={busy}
            problem={problem}
            withPayment
            cardFeeFor={(category) => cardPriceFor(cardPrices, category)}
            // Family member changed to Individual or Antenatal: a fresh
            // registration, so the card fee is paid (requests 160, 165).
            feeRequiredIf={familyId ? (details) => details.category !== 'family' : undefined}
            familyCard={familyId ? (familyCard ?? '') : undefined}
            familyCovers
            familyPaid={
              familyId && familyStart
                ? familyStart.paid.map((payment) => ({
                    key: String(payment.id),
                    label: payment.lines.map((line) => line.label).join(', ') || 'Payment',
                    amount: naira(Number(payment.amount)),
                    detail: `${payment.patient?.full_name ?? ''} · ${new Date(
                      payment.received_at,
                    ).toLocaleDateString('en-GB', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}`,
                  }))
                : undefined
            }
            onSave={(details, cardFee) => save(details, cardFee)}
          />
        )}
      </div>
    </AppShell>
  )
}

// The address (?family=) is read in the browser, so the page waits for it.
export default function RegisterPatientPage() {
  return (
    <Suspense fallback={null}>
      <RegisterPatient />
    </Suspense>
  )
}
