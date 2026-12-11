/*
 * app/lab/print/page.tsx: one lab request's results on paper, to hand to
 * the patient (?r=12).
 *
 * Why: Anthony, 2026-12-09 (request 309b): the Lab prints a patient's lab
 * results for the patient, separate from the medical record.
 *
 * On paper: the hospital's letterhead, the patient's name and number, who
 * asked and when, then each test with its values, units and normal ranges,
 * High or Low beside a value outside its range, and who recorded it and
 * when. A test still waiting says Pending. A line to sign at the end. The
 * file name, if saved as PDF, is the patient's name and number.
 *
 * Never: print anything from the record but this request's results, or a
 * cancelled result.
 */
'use client'

import Link from 'next/link'
import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import styles from './print.module.css'
import AppShell from '@/components/shell/AppShell'
import Logo from '@/components/brand/Logo'
import { BRAND } from '@/lib/brand/brand'
import { HOSPITAL_TIME_ZONE } from '@/lib/time/zone'
import {
  getLabRequest,
  loadRequestResults,
  type LabRequest,
  type RequestResult,
} from '@/lib/lab/lab'
import { markOf } from '@/lib/lab/ranges'
import { useRightPage } from '@/lib/auth/routes'
import { useAuth } from '@/lib/auth/session'

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', {
    timeZone: HOSPITAL_TIME_ZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

// The same test, whatever the capitals and spaces.
const sameTest = (one: string, other: string) =>
  one.trim().toLowerCase() === other.trim().toLowerCase()

function PrintResults() {
  const auth = useAuth()
  useRightPage(auth.status, '/lab/print/')
  const params = useSearchParams()
  const requestId = Number(params.get('r')) || null
  const { client } = auth
  const [request, setRequest] = useState<LabRequest | null | undefined>(undefined)
  const [results, setResults] = useState<RequestResult[]>([])
  // For the ranges that differ for men and women; null when not known.
  const [sex, setSex] = useState<string | null>(null)

  // ===== 1. The request and its results, never a cancelled one =====
  useEffect(() => {
    if (!client || !requestId || auth.status !== 'ready') return
    let current = true
    Promise.all([getLabRequest(client, requestId), loadRequestResults(client, requestId)]).then(
      async ([found, all]) => {
        if (!current) return
        setResults(all.filter((one) => !one.voided_at))
        setRequest(found)
        if (!found) return
        const { data } = await client
          .from('patients')
          .select('sex')
          .eq('id', found.patient_id)
          .maybeSingle()
        if (current) setSex((data as { sex: string | null } | null)?.sex ?? null)
      },
    )
    return () => {
      current = false
    }
  }, [client, requestId, auth.status])

  if (auth.status !== 'ready' || !client) return null

  // ===== 2. Print, with the file named after the patient =====
  function print() {
    const title = document.title
    if (request?.patient)
      document.title = `${request.patient.full_name} ${request.patient.patient_number} lab results`
    window.addEventListener('afterprint', () => (document.title = title), { once: true })
    window.setTimeout(() => window.print(), 50)
  }

  return (
    <AppShell>
      <div className={styles.page}>
        <div className={styles.actions}>
          <button
            className={`${styles.button} ${styles.primary}`}
            onClick={print}
            disabled={!request || results.length === 0}
          >
            Print results
          </button>
          {request ? (
            <Link className={styles.button} href={`/lab/result/?r=${request.id}`}>
              Back to the results
            </Link>
          ) : null}
        </div>

        {requestId && request === undefined ? <p className={styles.muted}>Loading…</p> : null}
        {!requestId || request === null ? (
          <p className={styles.muted}>These results were not found.</p>
        ) : null}
        {request && results.length === 0 ? (
          <p className={styles.muted}>No results have been sent for this request yet.</p>
        ) : null}

        {/* ===== 3. The results, as they print ===== */}
        {request && request.patient && results.length > 0 ? (
          <article className={`${styles.sheet} lightOnly`}>
            <header className={styles.letterhead}>
              <Logo size={64} />
              <div>
                <h1>{BRAND.name.toUpperCase()}</h1>
                {BRAND.address ? <p>{BRAND.address}</p> : null}
              </div>
            </header>
            <div className={styles.redLine} aria-hidden="true" />
            <h2>Laboratory results</h2>

            <dl className={styles.facts}>
              <div>
                <dt>Patient</dt>
                <dd>{request.patient.full_name}</dd>
              </div>
              <div>
                <dt>Patient number</dt>
                <dd>{request.patient.patient_number}</dd>
              </div>
              <div>
                <dt>Asked by</dt>
                <dd>{request.requester?.full_name ?? 'Staff'}</dd>
              </div>
              <div>
                <dt>Asked on</dt>
                <dd>{when(request.requested_at)}</dd>
              </div>
            </dl>

            {request.tests.map((test) => {
              const sent = results.filter((one) => sameTest(one.test, test))
              const whole = sent.some((one) => !one.boxes_left)
              return (
                <section key={test} className={styles.test}>
                  <h3>
                    {test}
                    {sent.length === 0 ? <small>Pending</small> : null}
                    {sent.length > 0 && !whole ? <small>More to come</small> : null}
                  </h3>
                  {sent.map((one) => (
                    <div key={one.id} className={styles.result}>
                      {one.result.split('\n').map((line, at) => {
                        const mark = markOf(line, sex)
                        return (
                          <div key={at} className={mark ? styles.out : undefined}>
                            {line}
                            {mark ? <b>{mark === 'high' ? ' ↑ High' : ' ↓ Low'}</b> : null}
                          </div>
                        )
                      })}
                      {one.file_name ? (
                        <small>A printout of this result is kept with the record.</small>
                      ) : null}
                      <small>
                        {one.recorder?.full_name ?? 'Laboratory'} · {when(one.recorded_at)}
                      </small>
                    </div>
                  ))}
                </section>
              )
            })}

            <div className={styles.signatures}>
              <span>Signed: Laboratory</span>
              <span>Date</span>
            </div>
          </article>
        ) : null}
      </div>
    </AppShell>
  )
}

// The address is read in the browser, so the page waits for it.
export default function PrintResultsPage() {
  return (
    <Suspense fallback={null}>
      <PrintResults />
    </Suspense>
  )
}
