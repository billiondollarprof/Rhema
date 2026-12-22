/*
 * app/patients/record/page.tsx: one patient's medical record.
 *
 * Why: the demo's medical record, for the nursing station and the
 * consultant rooms. The patient comes from the address:
 * /patients/record/?p=12.
 *
 * The order on opening:
 *   1. Check this person has medical access. If not, say so and stop.
 *   2. Write "who opened this record" (openRecord). The database answers
 *      for nothing until that is done, and the admin sees every opening.
 *   3. Read the record, and show the allergy banner above everything.
 *
 * Layout (Anthony, 2026-10-29: simple, seamless, aligned): on a phone,
 * one column. On a wide screen, the day's work on the left and the
 * background facts on the right (allergies, profile, conditions).
 *
 * Since 2026-11-16 (request 217c, his yes 218b): a summary at the top,
 * then each role's own work first. In a consulting room: the consultation
 * note (open), lab, prescriptions, then the medication chart. Everybody
 * else: the doctor's treatment plan at the top, then the medication chart,
 * vital signs and nursing notes. Visits by day sits near the bottom.
 * Current medications and Doses given open inside the chart (request 221a).
 *
 * Files (request 128): scans, results and old paper files sit in their own
 * section. Print (was Download, request 227h) asks "Full medical history" (printed, or saved as a
 * PDF from the print window) or "Attachments only" (each file to the
 * device).
 *
 * With no network (request 224): a record not already in memory opens from
 * the copy kept on this device for patients with a visit open now
 * (lib/offline/recordCopy.ts), under a banner saying so. That opening is
 * noted and written in the activity log when the network is back.
 *
 * Births (requests 323 to 325): an antenatal mother's file shows the
 * pregnancy card at the top (the due date, and Baby born from 30 days
 * before); a child under 5 shows Vaccines under the vital signs. A baby
 * born here, not yet named, shows Add name (request 335).
 *
 * Never: show any part of the record before openRecord succeeds, except
 * the device copy, whose saving was itself logged.
 */
'use client'

import { HOSPITAL_TIME_ZONE } from '@/lib/time/zone'
import { markDispensedSeenFor } from '@/lib/pharmacy/pharmacy'
import { noteOfflineView, readSavedRecord, type SavedRecord } from '@/lib/offline/recordCopy'
import { AntenatalSection, ConsentSection } from './_parts/Antenatal'
import MediaConsentSection from './_parts/MediaConsent'
import { PregnancyCard, VaccinesSection } from './_parts/Births'
import { useFeature } from '@/lib/features/features'
import { AddNameCard } from './_parts/BabyName'
import { isYoungChild } from '@/lib/record/births'
import { hospitalDay } from '@/lib/time/zone'
import { serverNow } from '@/lib/time/serverTime'
import Link from 'next/link'
import { Suspense, useCallback, useEffect, useState } from 'react'
import { onChange } from '@/lib/live/changes'
import { useSearchParams } from 'next/navigation'
import AppShell from '@/components/shell/AppShell'
import PersonBadge from '@/components/auth/PersonBadge'
import Icon from '@/components/shell/Icon'
import { AllergiesSection, ConditionsSection, ProfileSection } from './_parts/Background'
import AttachmentPicker from './_parts/AttachmentPicker'
import FilesSection from './_parts/Files'
import LabSection from './_parts/Lab'
import NotSent from './_parts/NotSent'
import PrescriptionsSection from './_parts/Prescriptions'
import MedicationChart from './_parts/Chart'
import ConsultationsSection from './_parts/Consultation'
import { NursingNotesSection, VitalsSection } from './_parts/Observations'
import { PlanBanner, SummaryCard, VisitsSection } from './_parts/Summary'
import styles from './_parts/record.module.css'
import buttons from '../_parts/patients.module.css'
import { ageFrom } from '@/lib/patients/age'
import type { PatientFile } from '@/lib/patients/patientFiles'
import { getPatient, sexWords, type PatientResult } from '@/lib/patients/patients'
import { loadRecord, openRecord, openingIsOld, type MedicalRecord } from '@/lib/record/record'
import OpenAgain from './_parts/OpenAgain'
import { useRightPage } from '@/lib/auth/routes'
import { useAuth } from '@/lib/auth/session'
import { actsAsDoctor, setsPrices } from '@/lib/auth/roles'
import { emailRecord } from '@/lib/record/emailRecord'
import { recall, remember } from '@/lib/cache/memory'
import StayPill from '@/components/stay/StayPill'

// ===== 1. The allergy banner =====
// Red: allergies on file. Green: asked, and none. Amber: nobody has asked yet.
function AllergyBanner({ record }: { record: MedicalRecord }) {
  const allergies = record.allergies.filter((a) => !a.voided_at)
  if (allergies.length > 0) {
    return (
      <div className={`${styles.banner} ${styles.bannerRed}`} role="alert">
        Allergic to:{' '}
        {allergies.map((a) => `${a.allergen}${a.severe ? ' (severe)' : ''}`).join(', ')}
      </div>
    )
  }
  if (record.profile?.no_known_allergies) {
    return <div className={`${styles.banner} ${styles.bannerGreen}`}>No known allergies</div>
  }
  return (
    <div className={`${styles.banner} ${styles.bannerAmber}`}>
      Allergies not recorded yet. Remember to ask the patient about allergies.
    </div>
  )
}

function PatientRecord() {
  const auth = useAuth()
  useRightPage(auth.status, '/patients/record/')
  const id = Number(useSearchParams().get('p')) || null
  const { client, staff } = auth
  // Request 354: the baby's vaccines show only while Immunisation is on.
  const immunisation = useFeature(client, 'immunisation')
  const allowed = Boolean(staff?.can_medical)
  const staffId = staff?.id ?? null
  // A consulting room: the doctor's view of the record (request 217c).
  const inConsultingRoom = staff?.room?.kind === 'consultation'

  // What this person already loaded stays in memory, so the record shows at
  // once and stays if the network drops (Anthony, 2026-11-11). Memory only:
  // closing the app or signing out empties it.
  const [patient, setPatient] = useState<PatientResult | null | undefined>(
    () => recall<PatientResult>(auth.staff?.id, `patient:${id}`) ?? undefined,
  )
  const [record, setRecord] = useState<MedicalRecord | null>(() =>
    recall<MedicalRecord>(auth.staff?.id, `record:${id}`),
  )
  const [refused, setRefused] = useState(false)
  // Past 12 hours since opening: what shows stays, and the screen says it
  // has stopped updating (request 248).
  const [stale, setStale] = useState(false)
  // The copy kept for no network (request 224): shown, with a banner, when
  // the record cannot be read now.
  const [saved, setSaved] = useState<(SavedRecord & { savedAt: number }) | null>(null)
  // The files on the record, for Download (Files section tells us).
  const [files, setFiles] = useState<PatientFile[]>([])
  const [choosing, setChoosing] = useState(false)
  const [picking, setPicking] = useState(false)
  // Emailing the record to the patient: asking, sending, then the answer.
  const [emailStep, setEmailStep] = useState<'ask' | 'sending' | null>(null)
  const [emailAnswer, setEmailAnswer] = useState<string | null>(null)

  // ===== 2. Open, then read =====
  useEffect(() => {
    if (!client || !id || auth.status !== 'ready' || !allowed) return
    let current = true
    // Nothing in memory: the copy kept for no network shows at once, while
    // the network is tried (request 224).
    const fromCopy = async () => {
      if (!staffId || recall(staffId, `record:${id}`)) return null
      const copy = await readSavedRecord(staffId, id)
      if (copy && current) {
        setPatient((now) => now ?? copy.patient)
        setRecord((now) => now ?? copy.record)
        setSaved(copy)
      }
      return copy
    }
    // The network failed and the copy is showing: noted, and written in the
    // activity log when the network is back.
    const offline = (copy: SavedRecord | null) => {
      if (copy && staffId) noteOfflineView(staffId, id)
    }
    ;(async () => {
      const copy = await fromCopy()
      const found = await getPatient(client, id)
      if (!current) return
      if (!found && copy) {
        offline(copy)
        return
      }
      // A patient not found while one is already showing (no network) keeps
      // what is showing.
      if (found || !recall(staffId ?? undefined, `patient:${id}`)) setPatient(found)
      if (!found) return
      const opened = await openRecord(client, id)
      if (!current) return
      if (!opened && copy) {
        offline(copy)
        return
      }
      if (!opened) {
        // Not opened, and nothing loaded before: the screen says so. If the
        // record is already showing, it stays.
        if (!recall(staffId ?? undefined, `record:${id}`)) setRefused(true)
        return
      }
      const loaded = await loadRecord(client, id)
      if (!loaded && copy) {
        offline(copy)
        return
      }
      if (!loaded) {
        if (!recall(staffId ?? undefined, `record:${id}`)) setRefused(true)
        return
      }
      if (staffId) remember(staffId, `record:${id}`, loaded)
      if (current) {
        setRecord(loaded)
        // Read from the database: the copy is no longer what shows.
        setSaved(null)
      }
      // Opening the record clears this doctor's "dispensed" notices for
      // this patient (request 171c).
      if (staffId) void markDispensedSeenFor(client, staffId, id)
    })()
    return () => {
      current = false
    }
  }, [client, id, auth.status, allowed, staffId])

  // Read again after a change. The opening is still fresh, so no new one.
  const reload = useCallback(() => {
    if (openingIsOld()) {
      setStale(true)
      return
    }
    if (client && id)
      loadRecord(client, id).then((loaded) => {
        if (!loaded) return
        setStale(false)
        if (staffId) remember(staffId, `record:${id}`, loaded)
        setRecord(loaded)
      })
  }, [client, id, staffId])

  // Something saved by anybody (a nurse's vitals, a lab result): show it at
  // once, without leaving the record (request 157).
  const opened = record !== null
  useEffect(() => {
    if (!client || !opened) return
    return onChange(client, 'records', reload)
  }, [client, opened, reload])

  if (auth.status !== 'ready' || !client || !staff) return null

  // ===== 2b. Download =====
  const liveFiles = files.filter((file) => !file.removed_at)

  // The name a saved file starts with, so files sort by patient
  // (Anthony, 2026-11-02): "Ngozi Okafor RMC-000077".
  const fileStem = patient ? `${patient.full_name} ${patient.patient_number}` : 'Patient'

  function printHistory() {
    setChoosing(false)
    // Every part of the record open on paper, then the print window, where
    // "Save as PDF" makes a file of it. The browser names that file after
    // the page title, so the title is the patient's name and number while
    // the window is open.
    document.querySelectorAll('details').forEach((part) => {
      part.open = true
    })
    const title = document.title
    document.title = `${fileStem} medical history`
    // Put the title back once the print window closes (some browsers do
    // not wait at print(), so this listens for the close instead).
    window.addEventListener('afterprint', () => (document.title = title), { once: true })
    window.setTimeout(() => window.print(), 100)
  }

  const back = id ? (
    <>
      {/* Always in view, so a lab request never hides in a folded section. */}
      {allowed && patient && actsAsDoctor(staff) ? (
        <Link
          className={`${buttons.button} ${buttons.primary}`}
          href={`/pharmacy/prescribe/?p=${id}`}
        >
          Prescribe
        </Link>
      ) : null}
      {allowed && patient ? (
        <Link className={`${buttons.button} ${buttons.primary}`} href={`/lab/request/?p=${id}`}>
          Request lab
        </Link>
      ) : null}
      {/* A bill for a procedure, an operation, the bed fee and the rest
          (request 235, part 3): doctors and the matron. */}
      {allowed && patient && setsPrices(staff) ? (
        <Link className={buttons.button} href={`/bills/add/?p=${id}`}>
          Add a bill
        </Link>
      ) : null}
      {allowed && record ? (
        <button
          className={buttons.button}
          onClick={() => {
            setPicking(false)
            setChoosing(!choosing)
          }}
        >
          Print
        </button>
      ) : null}
      {/* Print and Email (request 227h, 2026-11-18: "normally it should be
          print, and if the person adds their email, it should also be sent
          to email"). Email always shows; with no email on file it says who
          adds one. */}
      {allowed && record && patient ? (
        <button
          className={buttons.button}
          onClick={() => {
            setChoosing(false)
            setEmailAnswer(null)
            setEmailStep('ask')
          }}
        >
          Email record
        </button>
      ) : null}
      <Link className={buttons.button} href={`/patients/?p=${id}`}>
        Back to patient
      </Link>
    </>
  ) : null

  // ===== 3. The reasons the record cannot be shown =====
  let stop: string | null = null
  if (!allowed) stop = 'The medical record is open to doctors, nurses and the matron only.'
  else if (!id || patient === null) stop = 'This patient was not found.'
  else if (refused) stop = 'The record could not be opened. Check your connection and try again.'

  const props = record && id ? { client, staffId: staff.id, patientId: id, record, reload } : null

  return (
    <AppShell>
      <div className={styles.page}>
        <div className={`${styles.header} ${styles.noPrint}`}>
          {patient ? <PersonBadge name={patient.full_name} /> : null}
          <div>
            <h2>
              {patient ? patient.full_name : 'Medical record'}
              {patient ? <StayPill client={client} patientId={patient.id} /> : null}
            </h2>
            {patient ? (
              <small>
                {patient.patient_number} · {ageFrom(patient.date_of_birth)} ·{' '}
                {sexWords(patient.sex)}
              </small>
            ) : null}
            {patient?.from_old_file ? (
              <span className={buttons.oldFileMark}>
                <Icon name="file" size={13} /> From old file
              </span>
            ) : null}
          </div>
          {back}
        </div>

        {/* ----- Download: which part ----- */}
        {choosing ? (
          <div className={`${styles.choice} ${styles.noPrint}`}>
            <b>What do you want to print?</b>
            <div className={buttons.buttons}>
              <button className={`${buttons.button} ${buttons.primary}`} onClick={printHistory}>
                Full medical history
              </button>
              {liveFiles.length > 0 ? (
                <button
                  className={buttons.button}
                  onClick={() => {
                    setChoosing(false)
                    setPicking(true)
                  }}
                >
                  Download attachments ({liveFiles.length})
                </button>
              ) : null}
              <button className={buttons.button} onClick={() => setChoosing(false)}>
                Cancel
              </button>
            </div>
            <small className={styles.muted}>To keep a file, choose Save as PDF.</small>
          </div>
        ) : null}
        {/* ----- No email on file: who adds one (only the Front Desk changes a
            patient's details, Anthony's rule of 2026-11-11) ----- */}
        {emailStep && patient && !patient.email ? (
          <div className={`${styles.choice} ${styles.noPrint}`}>
            <b>{patient.full_name} has no email address yet.</b>
            <small className={styles.muted}>
              Ask the Front Desk to add it on the patient&apos;s details, under Edit details. Then
              tap Email record again.
            </small>
            <div className={buttons.buttons}>
              <button className={buttons.button} onClick={() => setEmailStep(null)}>
                Close
              </button>
            </div>
          </div>
        ) : null}
        {/* ----- Email the record, to the patient's own email only ----- */}
        {emailStep && patient?.email ? (
          <div className={`${styles.choice} ${styles.noPrint}`}>
            <b>Email the medical record to {patient.email}?</b>
            <small className={styles.muted}>
              Only send it because the patient asked. It goes to this email address and no other.
            </small>
            <div className={buttons.buttons}>
              <button
                className={`${buttons.button} ${buttons.primary}`}
                disabled={emailStep === 'sending'}
                onClick={async () => {
                  setEmailStep('sending')
                  const result = await emailRecord(client, patient.id)
                  setEmailStep(null)
                  setEmailAnswer(result ?? `Sent to ${patient.email}.`)
                }}
              >
                {emailStep === 'sending' ? 'Sending…' : 'Send'}
              </button>
              <button
                className={buttons.button}
                disabled={emailStep === 'sending'}
                onClick={() => setEmailStep(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : null}
        {emailAnswer ? <p className={`${styles.muted} ${styles.noPrint}`}>{emailAnswer}</p> : null}
        {picking ? (
          <AttachmentPicker
            client={client}
            files={liveFiles}
            zipName={`${fileStem} attachments.zip`}
            onClose={() => setPicking(false)}
          />
        ) : null}

        {/* On paper, the patient's name and number head the history. */}
        {patient ? (
          <p className={styles.printOnly}>
            <b>{patient.full_name}</b> · {patient.patient_number} · {ageFrom(patient.date_of_birth)}{' '}
            · {sexWords(patient.sex)}
          </p>
        ) : null}

        {stop ? <p className={styles.muted}>{stop}</p> : null}
        {!stop && !props ? <p className={styles.muted}>Opening the record…</p> : null}

        {/* ===== 4. The record ===== */}
        {!stop && props && patient ? (
          <>
            <NotSent staffId={staff.id} patientId={props.patientId} />
            <OpenAgain stale={stale} />
            {saved ? (
              <div className={`${styles.banner} ${styles.bannerAmber}`} role="status">
                No network. This is the copy kept on this device at{' '}
                {new Date(saved.savedAt).toLocaleTimeString('en-GB', {
                  timeZone: HOSPITAL_TIME_ZONE,
                  hour: '2-digit',
                  minute: '2-digit',
                })}
                . New entries wait here and are sent when the network is back.
              </div>
            ) : null}
            <AllergyBanner record={props.record} />
            <SummaryCard record={props.record} />
            {/* Add name on a baby born here (request 335). The database
                says whether this file is one. */}
            {patient.full_name.startsWith('Baby of ') && !saved ? (
              <AddNameCard
                client={client}
                patientId={props.patientId}
                onNamed={(fullName) => setPatient({ ...patient, full_name: fullName })}
              />
            ) : null}
            {/* The due date and Baby born, for an antenatal mother
                (requests 323 to 325). */}
            {patient.category === 'antenatal' && patient.sex === 'female' && !saved ? (
              <PregnancyCard client={client} patientId={props.patientId} />
            ) : null}
            {/* The doctor's plan, at the top for everybody but the doctor
                writing it (request 217c). */}
            {!inConsultingRoom ? <PlanBanner record={props.record} /> : null}
            <div className={styles.columns}>
              {/* Each role sees its own work first (request 217c): the
                  doctor the note, then lab; everybody else the chart,
                  vital signs and nursing notes. */}
              {inConsultingRoom ? (
                <div className={styles.column}>
                  <ConsultationsSection
                    {...props}
                    patientName={patient.full_name}
                    canWrite={inConsultingRoom}
                    canPrescribe={actsAsDoctor(staff)}
                    canRequestLab={staff.can_medical}
                  />
                  <LabSection
                    client={client}
                    patientId={props.patientId}
                    sex={patient.sex}
                    saved={saved?.lab}
                  />
                  <PrescriptionsSection client={client} patientId={props.patientId} />
                  <MedicationChart {...props} />
                  <VitalsSection {...props} />
                  {/* A young child's vaccines, like the vital signs
                      (request 323). */}
                  {immunisation.on === true &&
                  isYoungChild(patient.date_of_birth, hospitalDay(serverNow())) &&
                  !saved ? (
                    <VaccinesSection client={client} patientId={props.patientId} />
                  ) : null}
                  <NursingNotesSection {...props} />
                  <VisitsSection record={props.record} />
                  <FilesSection
                    client={client}
                    staffId={staff.id}
                    patientId={props.patientId}
                    fromOldFile={patient.from_old_file}
                    onLoaded={setFiles}
                    saved={saved?.files}
                  />
                </div>
              ) : (
                <div className={styles.column}>
                  <MedicationChart {...props} />
                  <VitalsSection {...props} />
                  {/* A young child's vaccines, like the vital signs
                      (request 323). */}
                  {immunisation.on === true &&
                  isYoungChild(patient.date_of_birth, hospitalDay(serverNow())) &&
                  !saved ? (
                    <VaccinesSection client={client} patientId={props.patientId} />
                  ) : null}
                  <NursingNotesSection {...props} />
                  <ConsultationsSection
                    {...props}
                    patientName={patient.full_name}
                    canWrite={inConsultingRoom}
                    canPrescribe={actsAsDoctor(staff)}
                    canRequestLab={staff.can_medical}
                  />
                  <LabSection
                    client={client}
                    patientId={props.patientId}
                    sex={patient.sex}
                    saved={saved?.lab}
                  />
                  <PrescriptionsSection client={client} patientId={props.patientId} />
                  <VisitsSection record={props.record} />
                  <FilesSection
                    client={client}
                    staffId={staff.id}
                    patientId={props.patientId}
                    fromOldFile={patient.from_old_file}
                    onLoaded={setFiles}
                    saved={saved?.files}
                  />
                </div>
              )}
              <div className={styles.column}>
                <AllergiesSection {...props} />
                <ProfileSection
                  key={props.record.profile ? 'saved' : 'new'}
                  {...props}
                  female={patient.sex === 'female'}
                />
                <ConditionsSection {...props} />
                {/* The hospital's antenatal card (request 170), for antenatal
                    patients; the operation consent for every patient. */}
                {patient.category === 'antenatal' ? (
                  <AntenatalSection
                    client={client}
                    staffId={staff.id}
                    patientId={props.patientId}
                    lmp={props.record.profile?.last_menstrual_period ?? null}
                    vitals={props.record.vitals}
                    doses={props.record.doses}
                    profile={props.record.profile}
                    allergies={props.record.allergies}
                    reloadRecord={props.reload}
                  />
                ) : null}
                <ConsentSection client={client} staffId={staff.id} patientId={props.patientId} />
                {/* Beside it, for antenatal patients: the consent to be filmed
                    for social media (request 340). */}
                {patient.category === 'antenatal' ? (
                  <MediaConsentSection
                    client={client}
                    staffId={staff.id}
                    patientId={props.patientId}
                  />
                ) : null}
              </div>
            </div>
          </>
        ) : null}
      </div>
    </AppShell>
  )
}

export default function PatientRecordPage() {
  return (
    <Suspense fallback={null}>
      <PatientRecord />
    </Suspense>
  )
}
