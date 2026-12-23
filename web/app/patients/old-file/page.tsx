/*
 * app/patients/old-file/page.tsx: Register from old file.
 *
 * Why: request 128 (Anthony, 2026-11-02), for the patients the hospital
 * already has on paper: "they will just put the patient name, the full name
 * and the phone number. Then they will now upload the patient's documents
 * there." The old card number is not used; the patient gets their own RMC
 * number like everybody else. One patient at a time, never in batches.
 *
 * 2026-11-10: only the name is needed. Anthony: "Phone number and date of
 * birth should not be compulsory for old files only because they do not
 * have such data currently... Name of patient is enough, the rest says
 * (optional), including attachment of file." A phone number that is typed
 * must still be 11 digits. New patients (Register patient) need them all.
 *
 * In order:
 *   1. the Front Desk types the full name, and the phone number, date of
 *      birth, sex and the scans and PDFs of the old file if they have them;
 *   2. if a phone number is typed and a patient with it is already
 *      registered, they see
 *      them first and can use that patient instead (a family may share a
 *      phone, so "register a new patient" stays possible);
 *   3. the patient is saved, then each file is sent and recorded. A file
 *      that fails can be sent again without saving the patient twice.
 *
 * Antenatal and Family (request 227o, 2026-11-19): choosing Antenatal shows
 * the antenatal card's details (saved into the antenatal booking); a Family
 * patient gets "Add family member" after saving, which starts the family
 * and opens a fresh old file form that joins it (?family=12).
 *
 * Category first (request 228b, 2026-11-20), as on Register patient: a drop
 * down at the top. Family shows the Family details card, then Add family
 * member opens this old file form for the first member, with the family's
 * address; Save registers the family and that member together.
 *
 * Never: register silently over a patient with the same phone. Never show
 * the old file's contents here: only somebody with the medical record may
 * open it.
 *
 * Its pieces are in _parts/ (request 363, 2026-12-23).
 */
'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import AppShell from '@/components/shell/AppShell'
import Icon from '@/components/shell/Icon'
import FamilyDetailsForm, { checkFamily, tidyFamily } from '../_parts/FamilyDetailsForm'
import styles from '../_parts/patients.module.css'
import fileStyles from '../_parts/files.module.css'
import payStyles from '../_parts/payments/payments.module.css'
import type { ReadyFile } from '@/lib/files/files'
import { attachFiles } from '@/lib/patients/patientFiles'
import {
  cleanPhone,
  EMPTY_FAMILY,
  familyNumber,
  findSamePhone,
  loadFamily,
  phoneLooksRight,
  registerFamily,
  registerFromOldFile,
  type Family,
  type FamilyDetails,
  saveAntenatalDetails,
  type Category,
  type PatientCard,
  type PatientResult,
  type Sex,
} from '@/lib/patients/patients'
import { useRightPage } from '@/lib/auth/routes'
import { useAuth } from '@/lib/auth/session'
import { SamePhone } from './_parts/SamePhone'
import { OldFileSaved } from './_parts/OldFileSaved'
import { OldFileForm } from './_parts/OldFileForm'

export default function OldFilePage() {
  const auth = useAuth()
  useRightPage(auth.status, '/patients/old-file/')
  const router = useRouter()
  const { client, staff } = auth

  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  // Optional: only if the old file has them.
  const [born, setBorn] = useState('')
  const [sex, setSex] = useState<Sex | null>(null)
  // The front desk asked for it (2026-11-16): individual, family or antenatal.
  // 2026-11-20 (request 228b): chosen first, in a drop down; empty until then.
  const [category, setCategory] = useState<Category | ''>(() =>
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('family')
      ? 'family'
      : '',
  )
  // A new family: its details, what is wrong with them, whether the first
  // member's form is open, and the family once saved (request 228b).
  const [family, setFamily] = useState<FamilyDetails>(EMPTY_FAMILY)
  const [familyShown, setFamilyShown] = useState<Record<string, string>>({})
  const [addingMember, setAddingMember] = useState(false)
  const [savedFamily, setSavedFamily] = useState<Family | null>(null)
  // The month the old file was first opened (Anthony, 2026-11-16: "they're
  // registering the patients month by month"). Kept after Register another,
  // because the next file is usually from the same month.
  const [month, setMonth] = useState('')
  // The rest of the card, folded away until somebody opens it (2026-11-16).
  const [more, setMore] = useState({
    email: '',
    address: '',
    town: '',
    lga: '',
    state: '',
    kinName: '',
    kinRelationship: '',
    kinPhone: '',
  })
  const setMorePart = (key: keyof typeof more) => (value: string) =>
    setMore({ ...more, [key]: value })
  const [files, setFiles] = useState<ReadyFile[]>([])
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [matches, setMatches] = useState<PatientResult[]>([])
  const [saved, setSaved] = useState<PatientCard | null>(null)
  const [failed, setFailed] = useState<ReadyFile[]>([])
  const [sentCount, setSentCount] = useState(0)

  // ===== 0a. The antenatal card's details (request 227o, 2026-11-19: "when
  // the person selects antenatal, did the person have the extra field...").
  // Saved into the antenatal booking, as on Register patient. =====
  const emptyAntenatal = {
    client_marital_status: '',
    client_religion: '',
    client_education: '',
    client_occupation: '',
    kin_occupation: '',
    kin_religion: '',
    kin_education: '',
    kin_age: '',
  }
  const [antenatal, setAntenatal] = useState(emptyAntenatal)
  const setAnte = (key: keyof typeof emptyAntenatal) => (value: string) =>
    setAntenatal((now) => ({ ...now, [key]: value }))

  // ===== 0b. A family started on another old file (request 227o: "adding
  // extra family members on the register from old file"). The address says
  // which family (?family=12); this patient joins it. =====
  const [familyId, setFamilyId] = useState<number | null>(() =>
    typeof window === 'undefined'
      ? null
      : Number(new URLSearchParams(window.location.search).get('family')) || null,
  )
  const [familyCard, setFamilyCard] = useState<string | null>(null)
  const [joining, setJoining] = useState(false)
  const newFamily = !familyId && category === 'family'
  useEffect(() => {
    if (!client || !familyId) return
    let current = true
    void familyNumber(client, familyId).then((found) => {
      if (current) setFamilyCard(found)
    })
    return () => {
      current = false
    }
  }, [client, familyId])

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

  // ===== 1. What is wrong with what was typed =====
  const cleanedPhone = cleanPhone(phone)
  const nameWrong = name.trim().length < 2 ? 'Type the full name.' : null
  // Optional: wrong only when something is typed and it is not 11 digits.
  const phoneWrong =
    cleanedPhone !== '' && !phoneLooksRight(cleanedPhone)
      ? 'Type an 11 digit phone number, like 08031234567.'
      : null
  const kinPhone = cleanPhone(more.kinPhone)
  const kinPhoneWrong =
    kinPhone !== '' && !phoneLooksRight(kinPhone)
      ? 'Type an 11 digit phone number, like 08031234567.'
      : null
  const emailWrong =
    more.email.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(more.email.trim())
      ? 'Check the email.'
      : null
  const bornWrong =
    born && new Date(born) > new Date() ? 'The date of birth cannot be in the future.' : null

  // ===== 2. Send the files for a saved patient =====
  async function sendFiles(patient: PatientCard, list: ReadyFile[]) {
    if (!client) return
    setProgress(`Sending file 1 of ${list.length}…`)
    const notSent = await attachFiles(client, patient.id, list, (done) =>
      setProgress(done < list.length ? `Sending file ${done + 1} of ${list.length}…` : null),
    )
    setProgress(null)
    setSentCount((count) => count + list.length - notSent.length)
    setFailed(notSent)
  }

  // ===== 3. Save: look for the same phone first =====
  async function save(skipCheck = false) {
    setTried(true)
    if (!client || !staff || nameWrong || phoneWrong || bornWrong || kinPhoneWrong || emailWrong)
      return
    if (!category) return
    // A new family: the family name must be there (request 228b).
    if (newFamily) {
      const wrong = checkFamily(family)
      setFamilyShown(wrong)
      if (Object.keys(wrong).length > 0) {
        setProblem('Fill in the family details first.')
        document.getElementById(`family-${Object.keys(wrong)[0]}`)?.focus()
        return
      }
    }
    setBusy(true)
    setProblem(null)
    if (!skipCheck && cleanedPhone !== '') {
      const found = await findSamePhone(client, cleanedPhone)
      if (found.length > 0) {
        setBusy(false)
        setMatches(found)
        return
      }
    }
    setMatches([])
    const extras = {
      email: more.email.trim().toLowerCase() || null,
      address: more.address.trim() || null,
      town: more.town || null,
      lga: more.lga || null,
      state: more.state || null,
      next_of_kin_name: more.kinName.trim() || null,
      next_of_kin_relationship: more.kinRelationship || null,
      next_of_kin_phone: kinPhone || null,
      first_registered_on: month ? `${month}-01` : null,
    }
    // A new family: the family and this first member, saved together.
    const result = newFamily
      ? await registerFamily(
          client,
          tidyFamily(family),
          {
            full_name: name.trim().replace(/\s+/g, ' '),
            phone: cleanedPhone || null,
            date_of_birth: born || null,
            sex,
            ...extras,
            from_old_file: true,
          },
          staff.id,
          // Its files need the network, so it does not wait on the device.
          false,
        )
      : await registerFromOldFile(
          client,
          name,
          cleanedPhone || null,
          staff.id,
          born || null,
          sex,
          category,
          {
            ...extras,
            ...(familyId && category === 'family' ? { family_id: familyId } : {}),
          },
        )
    const newFamilyId = 'familyId' in result ? (result.familyId as number | null) : null
    if (newFamilyId) {
      const found = await loadFamily(client, newFamilyId)
      setSavedFamily(found)
      setFamilyCard(found?.family_number ?? null)
    }
    if (result.problem || !result.patient) {
      setBusy(false)
      setProblem(result.problem)
      return
    }
    // The antenatal card's details go into the booking (request 227o).
    if (category === 'antenatal') {
      const typed = Object.fromEntries(
        Object.entries(antenatal).map(([key, value]) => [
          key,
          key === 'kin_age' ? (value ? Number(value) : null) : value.trim() || null,
        ]),
      )
      const problem = await saveAntenatalDetails(client, result.patient.id, typed)
      if (problem) setProblem(problem)
    }
    setSaved(result.patient)
    if (files.length > 0) await sendFiles(result.patient, files)
    setBusy(false)
  }

  function startAgain() {
    setName('')
    setPhone('')
    setBorn('')
    setSex(null)
    setCategory(familyId ? 'family' : '')
    setFamily(EMPTY_FAMILY)
    setFamilyShown({})
    setAddingMember(false)
    setSavedFamily(null)
    setAntenatal(emptyAntenatal)
    setMore({
      email: '',
      address: '',
      town: '',
      lga: '',
      state: '',
      kinName: '',
      kinRelationship: '',
      kinPhone: '',
    })
    setFiles([])
    setTried(false)
    setSaved(null)
    setFailed([])
    setSentCount(0)
    setProblem(null)
  }

  // ===== 4. After saving: the number, and the files =====
  if (saved) {
    return (
      <AppShell>
        <OldFileSaved
          savedFamily={savedFamily}
          saved={saved}
          progress={progress}
          failed={failed}
          sentCount={sentCount}
          busy={busy}
          setBusy={setBusy}
          sendFiles={sendFiles}
          joining={joining}
          setJoining={setJoining}
          client={client}
          setProblem={setProblem}
          router={router}
          setFamilyId={setFamilyId}
          startAgain={startAgain}
          setCategory={setCategory}
          problem={problem}
        />
      </AppShell>
    )
  }

  return (
    <AppShell>
      <div className={styles.page}>
        <div className={styles.head}>
          <h2>Register from old file</h2>
          <Link className={styles.button} href="/patients/register/">
            <Icon name="reg" size={16} /> Register patient
          </Link>
        </div>

        {/* ===== 5. A patient with this phone number already ===== */}
        {matches.length > 0 ? (
          <SamePhone matches={matches} router={router} busy={busy} save={save} />
        ) : null}

        {/* ===== 5b. The category, before anything else (request 228b) ===== */}
        {!familyId ? (
          <div className={`${styles.field} ${styles.categoryPick}`}>
            <label htmlFor="old-category">Category</label>
            <select
              id="old-category"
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

        {/* ===== 5c. A new family: its details, then its first member ===== */}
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
                      // The member starts with the family's address.
                      setMore((now) => ({
                        ...now,
                        address: family.address ?? '',
                        town: family.town ?? '',
                        lga: family.lga ?? '',
                        state: family.state ?? '',
                      }))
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

        {/* ===== 6. Name, phone, and the old file ===== */}
        {!category || (newFamily && !addingMember) ? null : (
          <OldFileForm
            month={month}
            setMonth={setMonth}
            name={name}
            tried={tried}
            nameWrong={nameWrong}
            setName={setName}
            phone={phone}
            phoneWrong={phoneWrong}
            setPhone={setPhone}
            born={born}
            bornWrong={bornWrong}
            setBorn={setBorn}
            sex={sex}
            setSex={setSex}
            familyId={familyId}
            category={category}
            setCategory={setCategory}
            familyCard={familyCard}
            emptyAntenatal={emptyAntenatal}
            antenatal={antenatal}
            setAnte={setAnte}
            more={more}
            setMorePart={setMorePart}
            client={client}
            staff={staff}
            emailWrong={emailWrong}
            kinPhoneWrong={kinPhoneWrong}
            files={files}
            setFiles={setFiles}
            busy={busy}
            problem={problem}
            save={save}
            newFamily={newFamily}
          />
        )}
      </div>
    </AppShell>
  )
}
