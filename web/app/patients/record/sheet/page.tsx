/*
 * app/patients/record/sheet/page.tsx: the ward's two sheets, full page: the
 * treatment sheet and the vital signs sheet (?p=12&s=drugs or &s=vitals).
 *
 * Why: Anthony, 2026-11-17 (request 224), from the ward's own paper sheets:
 * nurses want "their own... in form of a spreadsheet", free to type or to
 * pick. The treatment sheet has Time, Drug or fluid, Dose, Route and Sign,
 * with the ward's events (Blood connected...) shown in red as on paper. The
 * vital signs sheet has Time, Temp, Pulse, Resp, BP, SpO2 and Sign. A
 * line's time is when it is saved, by the database's clock (request 225:
 * the internet's time, not the device's), unless the nurse changes it. Sign
 * is the person signed in, with their room: nobody picks a name (request
 * 225: "the system keeps the audit trail for who did what").
 *
 * How it goes:
 *   1. Under the headings, the new line is empty, ready to fill in. Pick or
 *      type each box.
 *   2. Save: the line joins the sheet with the time and the name. On the
 *      treatment sheet, "+ Add another row" adds rows, saved together
 *      (request 227b); unsaved rows are kept 30 minutes (227j).
 *   3. Every line follows, newest first, by day, so a reading today sits
 *      above yesterday's and the change shows at a glance.
 *
 * Never: change a saved line (a wrong one is voided on the record page with
 * a reason), or let anybody but clinical staff in.
 *
 * Its pieces are in _parts/ (request 363, 2026-12-23).
 */
'use client'
import Link from 'next/link'
import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import styles from './sheet.module.css'
import { useRecord } from '../_parts/useRecord'
import AppShell from '@/components/shell/AppShell'
import { useRightPage } from '@/lib/auth/routes'
import { useAuth } from '@/lib/auth/session'
import OpenAgain from '../_parts/OpenAgain'
import { timeWords } from './_parts/shared'
import { TreatmentSheet } from './_parts/TreatmentSheet'
import { VitalsSheet } from './_parts/VitalsSheet'

// ===== 2. The page =====
function Sheet() {
  const auth = useAuth()
  useRightPage(auth.status, '/patients/record/sheet/')
  const params = useSearchParams()
  const id = Number(params.get('p')) || null
  const tab = params.get('s') === 'vitals' ? 'vitals' : 'drugs'
  const { client, staff } = auth
  const allowed = Boolean(staff?.can_medical)
  const { patient, record, savedAt, refused, stale, reload } = useRecord(
    client,
    staff?.id ?? null,
    id,
    allowed,
  )
  if (auth.status !== 'ready' || !client || !staff) return null
  // Who signs every line: the person signed in, with their room (225).
  const me = staff.room ? `${staff.full_name} · ${staff.room.name}` : staff.full_name

  return (
    <AppShell>
      <div className={styles.page}>
        {/* ----- The patient, the two sheets, back to the record ----- */}
        <div className={styles.head}>
          <div>
            <h2>{tab === 'vitals' ? 'Vital signs sheet' : 'Treatment sheet'}</h2>
            {patient ? (
              <small>
                {patient.full_name} · {patient.patient_number}
              </small>
            ) : null}
          </div>
          <Link className={styles.button} href={`/patients/record/?p=${id}`}>
            Back to the record
          </Link>
        </div>
        <div className={styles.tabs} role="tablist">
          <Link
            role="tab"
            aria-selected={tab === 'drugs'}
            href={`/patients/record/sheet/?p=${id}&s=drugs`}
            replace
          >
            Treatment
          </Link>
          <Link
            role="tab"
            aria-selected={tab === 'vitals'}
            href={`/patients/record/sheet/?p=${id}&s=vitals`}
            replace
          >
            Vital signs
          </Link>
        </div>
        <OpenAgain stale={stale} />
        {savedAt ? (
          <p className={styles.offline}>
            No network. This is the copy kept on this device at{' '}
            {timeWords(new Date(savedAt).toISOString())}.
          </p>
        ) : null}

        {!allowed ? <p className={styles.muted}>Only clinical staff open the sheets.</p> : null}
        {refused ? (
          <p className={styles.muted}>This record could not be opened. Try again.</p>
        ) : null}
        {allowed && !record && !refused ? (
          <p className={styles.muted}>Opening the record…</p>
        ) : null}

        {record && id && tab === 'drugs' ? (
          <TreatmentSheet
            client={client}
            staffId={staff.id}
            patientId={id}
            record={record}
            me={me}
            reload={reload}
          />
        ) : null}
        {record && id && tab === 'vitals' ? (
          <VitalsSheet
            client={client}
            staffId={staff.id}
            patientId={id}
            record={record}
            me={me}
            reload={reload}
          />
        ) : null}
      </div>
    </AppShell>
  )
}

export default function SheetPage() {
  return (
    <Suspense fallback={null}>
      <Sheet />
    </Suspense>
  )
}
