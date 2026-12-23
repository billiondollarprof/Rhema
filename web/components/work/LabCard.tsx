/*
 * components/work/LabCard.tsx: the Laboratory card, on Home and inside a
 * notice on Notifications (request 148). It shows a different
 * list to each person (request 115):
 *   Front Desk, Admin     tests waiting for payment: a price for each test
 *                         (the app adds them up), the mode (Cash, POS,
 *                         Transfer), Record payment (PriceForm.tsx). The
 *                         same tests on another request of the patient in
 *                         the last 24 hours: a warning first, with Take
 *                         payment anyway or Cancel (request 251).
 *   Laboratory            tests to do: Enter results; and a way to add a
 *                         result for a walk in.
 *   Doctor, Nurse, Matron results ready for the tests they asked for. A
 *                         tap opens the patient's record, where the result
 *                         sits.
 *
 * Why: Anthony, 2026-10-30: "Front desk usually add amount paid in naira not
 * just tap paid and they also add mode of payment." "You only send a copy
 * when a person requested for it."
 *
 * Never: show a result here. The result lives in the patient's record; this
 * card only says it is ready.
 */
'use client'

import { HOSPITAL_TIME_ZONE } from '@/lib/time/zone'
import Link from 'next/link'
import { useCallback, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import PriceForm from './PriceForm'
import { ClosedLines, useClosedWhilePaying } from './useClosedWhilePaying'
import SameWarning from '@/components/warnings/SameWarning'
import { elsewhereWords, sameTestsElsewhere, type Earlier } from '@/lib/orders/duplicates'
import {
  loadPriceChanges,
  loadPrices,
  priceOf,
  waitingPriceOf,
  type Price,
  type PriceChange,
} from '@/lib/prices/prices'
import styles from './work.module.css'
import type { StaffMember } from '@/lib/auth/session'
import { recall, remember } from '@/lib/cache/memory'
import { waitedSince } from '@/lib/patients/age'
import {
  listAwaitingPayment,
  listAwaitingTest,
  listMyReadyResults,
  markSampleTaken,
  markSeen,
  payLabRequestLines,
  type LabRequest,
  type PaymentMode,
} from '@/lib/lab/lab'
import { useRefresh } from '@/lib/live/useRefresh'
import { isClosed, whyOrderClosed } from '@/lib/payments/closed'
import { takesPayments } from '@/lib/auth/roles'
import StayPill from '@/components/stay/StayPill'

type View = 'pay' | 'lab' | 'mine'

// ===== 1. Which list this person sees =====
function viewFor(staff: StaffMember): View | null {
  // The Front Desk, or an admin who does not work with patients (request 213e).
  if (takesPayments(staff)) return 'pay'
  if (staff.role === 'laboratory') return 'lab'
  if (staff.can_medical) return 'mine'
  return null
}

const TITLES: Record<View, [string, string]> = {
  pay: ['Lab tests to pay for', 'Nothing waiting for payment.'],
  lab: ['Lab tests to do', 'No tests waiting.'],
  mine: ['Lab results ready for you', 'No new results.'],
}

// ===== 2. The card =====
export default function LabCard({
  client,
  staff,
  bare = false,
  patientId,
}: {
  client: SupabaseClient
  staff: StaffMember
  // Inside a notice: no frame and no heading, the notice is the heading.
  bare?: boolean
  // On a patient's details page (request 227k): only that patient's, and
  // only for the people who take payment.
  patientId?: number
}) {
  const view = patientId ? (takesPayments(staff) ? 'pay' : null) : viewFor(staff)
  // The last list shown, at once, while a fresh one loads (request 145).
  const [requests, setRequests] = useState<LabRequest[] | null>(() =>
    recall(staff.id, patientId ? `lab-pay-${patientId}` : `lab-${view}`),
  )

  // The patient just paid for, to offer their receipt.
  const [paidFor, setPaidFor] = useState<number | null>(null)
  // Paid at another desk first, cancelled or expired, while Take payment was
  // open here: said on the card, because the line itself leaves the list.
  const why = useCallback(
    (line: LabRequest) => whyOrderClosed(client, 'lab_requests', line.id),
    [client],
  )
  const { closed, watch, unsure, say, check, clear } = useClosedWhilePaying<LabRequest>(why)

  const load = useCallback(async () => {
    const found =
      view === 'pay'
        ? await listAwaitingPayment(client, patientId)
        : view === 'lab'
          ? await listAwaitingTest(client)
          : await listMyReadyResults(client, staff.id)
    // No network: what is showing stays.
    if (!found) return false
    setRequests(remember(staff.id, patientId ? `lab-pay-${patientId}` : `lab-${view}`, found))
    // "Payment saved" goes, because it has no name and could be read as the
    // closed one's.
    if (await check((was) => found.some((line) => line.id === was.id))) setPaidFor(null)
    return true
  }, [client, staff.id, view, patientId, check])

  // Now, every 30 seconds, and at once when anything is saved.
  useRefresh(client, Boolean(view), load)

  if (!view) return null
  // On a patient's page, nothing unpaid: no card at all (request 227k).
  if (patientId && requests && requests.length === 0 && !paidFor && closed.length === 0) return null
  // A doctor with nothing new sees no card at all, so Home stays quiet.
  if (view === 'mine' && (!requests || requests.length === 0)) return null

  const [title, empty] = TITLES[view]
  return (
    <div
      className={
        bare ? styles.bare : patientId ? `${styles.bare} ${styles.inPatient}` : styles.card
      }
      id={bare || patientId ? undefined : 'lab'}
    >
      {bare ? null : (
        <h3>
          {title}
          {requests && requests.length ? (
            <span className={styles.count}>{requests.length}</span>
          ) : null}
        </h3>
      )}
      {view === 'lab' ? (
        <div className={styles.labLinks}>
          <Link className={`${styles.button} ${styles.wide}`} href="/lab/result/">
            Add a result without a request
          </Link>
          {/* Every test, with no patient on it (Anthony, 2026-11-16). */}
          <Link className={`${styles.button} ${styles.wide}`} href="/lab/tests/">
            Lab test list
          </Link>
          {/* Find a patient's paid tests, to enter or correct (request 214). */}
          <Link className={`${styles.button} ${styles.wide}`} href="/lab/patient/">
            Find a patient&apos;s tests
          </Link>
        </div>
      ) : null}
      {requests === null ? <p className={styles.muted}>Loading…</p> : null}
      {requests && requests.length === 0 ? <p className={styles.muted}>{empty}</p> : null}
      {/* Straight after a payment: its receipt, one tap away (request 123). */}
      {paidFor ? (
        <div className={styles.paidBar}>
          <span>Payment saved.</span>
          <Link className={styles.button} href={`/payments/receipt/?latest=${paidFor}`}>
            Print receipt
          </Link>
        </div>
      ) : null}
      <ClosedLines lines={closed} />
      <div className={styles.queue}>
        {(requests ?? []).map((request) => (
          <LabEntry
            key={request.id}
            client={client}
            view={view}
            isAdmin={Boolean(staff.can_admin)}
            request={request}
            onDone={() => void load()}
            onPaying={(open) => watch(request, open)}
            onUnsure={() => unsure(request)}
            onClosed={(words) => {
              setPaidFor(null)
              say(request, words)
              void load()
            }}
            onPaid={(patientId) => {
              clear()
              setPaidFor(patientId)
              void load()
            }}
          />
        ))}
      </div>
    </div>
  )
}

// ===== 3. One request in the list =====
function LabEntry({
  client,
  view,
  isAdmin,
  request,
  onDone,
  onPaying,
  onUnsure,
  onClosed,
  onPaid,
}: {
  client: SupabaseClient
  view: View
  // An admin may change a set price (request 365).
  isAdmin: boolean
  request: LabRequest
  onDone: () => void
  // Told when Take payment opens and closes.
  onPaying: (open: boolean) => void
  // Told when a payment was sent and no clear answer came back.
  onUnsure: () => void
  onClosed: (words: string) => void
  onPaid: (patientId: number) => void
}) {
  const [paying, setPaying] = useState(false)
  const [marking, setMarking] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  // The price list, read when the form opens, so each test's price is
  // filled in (Settings, 2026-11-16). Empty when there is none or no network.
  const [prices, setPrices] = useState<Price[] | null>(null)
  // Lab prices still waiting for the admin (request 208).
  const [waiting, setWaiting] = useState<PriceChange[]>([])
  // The same tests on another request of this patient (request 251).
  const [same, setSame] = useState<Earlier[] | null>(null)
  const [checking, setChecking] = useState(false)

  // Take payment: first look for the same tests on another request in the
  // last 24 hours; if there are, warn before the price form opens.
  async function askToPay() {
    setChecking(true)
    const earlier = await sameTestsElsewhere(client, request.patient_id, request.id, request.tests)
    setChecking(false)
    if (earlier.length > 0) setSame(earlier)
    else startPaying()
  }

  function startPaying() {
    setSame(null)
    onPaying(true)
    setPaying(true)
    Promise.all([loadPrices(client), loadPriceChanges(client)]).then(([found, changes]) => {
      setWaiting(changes ?? [])
      setPrices(found ?? [])
    })
  }

  function closeForm() {
    onPaying(false)
    setPaying(false)
  }

  // From here this function says what happened, not the list.
  async function pay(lines: { label: string; amount: number }[], mode: PaymentMode) {
    onPaying(false)
    const answer = await payLabRequestLines(client, request.id, lines, mode)
    if (isClosed(answer)) {
      closeForm()
      onClosed(answer ?? '')
    } else if (answer) {
      // Not saved, or saved and the answer was lost. Look at once.
      onUnsure()
      onDone()
    }
    return answer
  }

  // The standard price; a test with none takes the new price still waiting,
  // marked, so the Front Desk knows it is not approved yet.
  const lineFor = (test: string) => {
    const standard = prices ? priceOf(prices, 'lab_test', test) : undefined
    if (standard) return { price: standard, note: undefined }
    const pending = waitingPriceOf(waiting, test)
    if (pending) return { price: pending.amount, note: 'New price, not yet approved by the admin' }
    return { price: undefined, note: undefined }
  }

  return (
    <div className={styles.entry}>
      <div className={styles.entryTop}>
        <div>
          <b>{request.patient?.full_name ?? 'Patient'}</b>
          <StayPill client={client} patientId={request.patient_id} />
          <small>
            {request.patient?.patient_number} · {request.tests.join(', ')}
          </small>
          <small>
            Asked by {request.requester?.full_name ?? 'staff'} · {waitedSince(request.requested_at)}{' '}
            ago
          </small>
          {/* Sent straight to the Lab: say so (request 227k). */}
          {view === 'pay' && request.status === 'completed' ? (
            <small className={styles.note}>Owed: already tested, not paid yet.</small>
          ) : null}
          {view === 'pay' && request.status === 'awaiting_test' ? (
            <small className={styles.note}>Sent straight to the Lab. Not paid yet.</small>
          ) : null}
          {request.note && view === 'lab' ? (
            <small className={styles.note}>Note: {request.note}</small>
          ) : null}
          {/* Some results sent, the rest pending (request 240h). */}
          {request.results_at && request.status !== 'completed' && view !== 'pay' ? (
            <small className={styles.note}>
              {view === 'lab'
                ? 'Some results sent. Pending results: open it to send the rest.'
                : 'Some results are ready. The rest are pending.'}
            </small>
          ) : null}
        </div>
      </div>

      <div className={styles.entryButtons}>
        {view === 'pay' && !paying && !same ? (
          <button
            className={`${styles.button} ${styles.primary}`}
            disabled={checking}
            onClick={() => void askToPay()}
          >
            {checking ? 'Checking…' : 'Take payment'}
          </button>
        ) : null}
        {/* Not paid yet: the test can still be done (request 232). The Front
            Desk keeps it as owed until the money is taken. */}
        {view === 'lab' && request.status === 'awaiting_payment' ? (
          <span className={styles.waitingPay}>Not paid yet</span>
        ) : null}
        {/* The sample, one tap (request 219c, number 4). */}
        {view === 'lab' &&
        (request.status === 'awaiting_test' || request.status === 'awaiting_payment') &&
        !request.sample_taken_at ? (
          <button
            className={styles.button}
            disabled={marking}
            onClick={async () => {
              setMarking(true)
              const failed = await markSampleTaken(client, request.id)
              setMarking(false)
              setProblem(failed)
              if (!failed) onDone()
            }}
          >
            {marking ? 'Saving…' : 'Sample taken'}
          </button>
        ) : null}
        {view === 'lab' &&
        request.sample_taken_at &&
        (request.status === 'awaiting_test' || request.status === 'awaiting_payment') ? (
          <span className={styles.sampleTaken}>
            Sample taken{' '}
            {new Date(request.sample_taken_at).toLocaleTimeString('en-GB', {
              timeZone: HOSPITAL_TIME_ZONE,
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
        ) : null}
        {view === 'lab' ? (
          <Link
            className={`${styles.button} ${styles.primary}`}
            href={`/lab/result/?r=${request.id}`}
          >
            Enter results
          </Link>
        ) : null}
        {view === 'mine' ? (
          <Link
            className={`${styles.button} ${styles.primary}`}
            href={`/patients/record/?p=${request.patient_id}#lab`}
            onClick={() => void markSeen(client, request.id)}
          >
            Open the record
          </Link>
        ) : null}
      </div>

      {problem ? <p className={styles.muted}>{problem}</p> : null}
      {same ? (
        <SameWarning
          words={elsewhereWords(same)}
          goLabel="Take payment anyway"
          onGo={startPaying}
          onCancel={() => setSame(null)}
        />
      ) : null}
      {paying && prices === null ? <p className={styles.muted}>Loading the prices…</p> : null}
      {paying && prices !== null ? (
        // A price for each test; the app adds them up (2026-10-31).
        <PriceForm
          formId={`lab-${request.id}`}
          labels={request.tests}
          // The doctor's price first (request 235), else the standard one. A
          // set price is taken as it is (request 365).
          prices={request.tests.map((test) =>
            request.prices?.[test] ? Number(request.prices[test]) : lineFor(test).price,
          )}
          fromDoctor={request.tests.map((test) => Boolean(request.prices?.[test]))}
          locked={request.tests.map(
            (test) =>
              !isAdmin &&
              Boolean(request.prices?.[test] || priceOf(prices, 'lab_test', test) !== undefined),
          )}
          notes={request.tests.map((test) => lineFor(test).note)}
          save={pay}
          onCancel={closeForm}
          onDone={() => {
            closeForm()
            onPaid(request.patient_id)
          }}
        />
      ) : null}
    </div>
  )
}
