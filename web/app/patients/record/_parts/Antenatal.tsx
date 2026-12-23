/*
 * record/_parts/Antenatal.tsx: the antenatal booking and the consent for an
 * operation, inside the medical record (request 170, 2026-11-09).
 *
 * Why: the hospital's antenatal card, which the matron wants in the app:
 * "these information have to be there including the one written at the
 * bottom with pen, for consent." His answers: documented means photos and
 * video; "no signature, you can put a checkbox to serve for the signature,
 * including name and date"; the consent form for "any patient".
 *
 * Sections in this file:
 *   1. Small form helpers.
 *   2. AntenatalSection (antenatal patients): the consent box for photos and
 *      video of the delivery; next of kin details; the totals; the routine
 *      tests; previous pregnancies (and the baby if it died).
 *   3. ConsentSection (every patient): consents saved, and a new one.
 *
 * Consent (request 227l, 2026-11-18): the signed form or the signature can
 * be added as a photo or scan, shrunk on the phone first; View signature
 * opens it.
 *
 * Never: save a consent without its tick, or change one after it is saved
 * (a wrong one is voided with a reason, and a new one is saved).
 *
 * Its pieces are in antenatal/ (request 363, 2026-12-23).
 */
'use client'
import { useCallback, useEffect, useState } from 'react'
import Section from './Section'
import { openingIsOld } from '@/lib/record/record'
import { loadPatientLab } from '@/lib/lab/lab'
import { type LabLine } from '@/lib/record/fromLab'
import { loadAntenatal } from '@/lib/record/antenatal'
import { onChange } from '@/lib/live/changes'
import { ClientPart, DueDate, HistoryPart, VisitsPart } from './AntenatalVisits'
import { type SectionProps, DocumentedBox } from './antenatal/fields'
import { BookingForm } from './antenatal/BookingForm'
import { TestsPart } from './antenatal/TestsPart'
import { PregnanciesPart } from './antenatal/PregnanciesPart'

// Kept reachable from here, so nobody who uses them had to change.
export { ConsentSection } from './antenatal/ConsentSection'

// ===== 2. The antenatal booking =====
export function AntenatalSection({
  client,
  staffId,
  patientId,
  lmp = null,
  vitals = [],
  doses = [],
  profile = null,
  allergies = [],
  reloadRecord,
}: SectionProps) {
  const [data, setData] = useState<Awaited<ReturnType<typeof loadAntenatal>> | null>(null)
  // The patient's lab results, for HB, urine, blood group (request 256).
  const [lab, setLab] = useState<LabLine[]>([])
  // Past 12 hours since opening the database answers reads with nothing,
  // so what shows is kept instead (request 248; the page says so).
  const load = useCallback(async () => {
    if (openingIsOld()) return
    const [antenatal, results] = await Promise.all([
      loadAntenatal(client, patientId),
      loadPatientLab(client, patientId),
    ])
    setData(antenatal)
    setLab(results.results)
  }, [client, patientId])
  useEffect(() => {
    // First read straight after the screen shows, then again whenever
    // anybody saves something (request 157).
    const first = window.setTimeout(() => void load(), 0)
    const stop = onChange(client, 'records', () => void load())
    return () => {
      window.clearTimeout(first)
      stop()
    }
  }, [client, load])

  if (!data) return null
  const live = (rows: { voided_at: string | null }[]) => rows.filter((row) => !row.voided_at).length
  return (
    <Section
      title="Antenatal booking"
      count={live(data.tests) + live(data.pregnancies) + live(data.visits)}
      open
    >
      {/* The rest of the card (2026-11-16): due date, visits, her details,
          her histories. */}
      <DueDate lmp={lmp} />
      <VisitsPart
        client={client}
        staffId={staffId}
        patientId={patientId}
        visits={data.visits}
        vitals={vitals}
        doses={doses}
        lab={lab}
        profile={profile}
        allergies={allergies}
        booking={data.booking}
        pregnancies={data.pregnancies}
        onDone={load}
      />
      <ClientPart
        key={`client-${data.booking?.client_tribe ?? ''}-${data.booking?.client_occupation ?? ''}`}
        client={client}
        staffId={staffId}
        patientId={patientId}
        booking={data.booking}
        onDone={load}
      />
      <HistoryPart
        key={`history-${data.booking?.history_yes.join(',') ?? ''}-${data.booking?.surgery_type ?? ''}`}
        client={client}
        staffId={staffId}
        patientId={patientId}
        booking={data.booking}
        onDone={load}
      />
      <DocumentedBox
        client={client}
        staffId={staffId}
        patientId={patientId}
        booking={data.booking}
        onDone={load}
      />
      <BookingForm
        key={`booking-${profile?.gravida ?? ''}-${profile?.para ?? ''}-${live(data.pregnancies)}`}
        client={client}
        staffId={staffId}
        patientId={patientId}
        booking={data.booking}
        onDone={load}
        profile={profile}
        births={live(data.pregnancies)}
        reloadRecord={reloadRecord}
      />
      <TestsPart
        client={client}
        staffId={staffId}
        patientId={patientId}
        tests={data.tests}
        onDone={load}
        lab={lab}
        profile={profile}
      />
      <PregnanciesPart
        client={client}
        staffId={staffId}
        patientId={patientId}
        pregnancies={data.pregnancies}
        onDone={load}
      />
    </Section>
  )
}
