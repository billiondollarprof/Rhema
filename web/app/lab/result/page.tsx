/*
 * app/lab/result/page.tsx: Enter results.
 *
 * Why: request 115. The lab opens a request (?r=12) and types one result
 * for each test, then taps Result ready. The results go straight into the
 * patient's record and the person who asked is alerted. With no request,
 * the lab picks the patient and types the test and result (a walk in).
 *
 * Each test can also carry a photo or PDF of the printout (slice 2): a
 * photo is shrunk in the phone before it is sent (lib/lab/files.ts).
 *
 * A test on the lab menu (lib/lab/catalogue.ts) shows its own boxes: a
 * number with its unit and usual range, or a pick such as Negative or +.
 * They are written as plain lines of result text, with the free text box
 * kept as the comment (request 196a, 2026-11-16). A test not on the menu
 * keeps the one free text box, as before.
 *
 * One test at a time (request 240h, 2026-11-24: "send the results without
 * sending everything... the other one... pending results... some of the
 * results takes three days"): the tests ready now are sent; the others stay
 * pending, and the request stays on the Lab's list. Opening it again shows
 * what was sent and a box for each test still pending.
 *
 * A test with several boxes (request 309c, 2026-12-09: "The full blood
 * count, which has its own PCV box"): the boxes already sent show as Sent,
 * and only the empty ones are open. When some boxes are still empty, the
 * Lab says whether the rest come later (the test stays pending) or stay
 * empty. The rest is sent later without cancelling anything.
 *
 * Drafts (request 309a): what is typed is kept on this device for 24
 * hours (lib/drafts/drafts.ts), so leaving the screen loses nothing. After
 * 24 hours, or at sign out, it is gone.
 * Print (request 309b): Print results opens the results on paper for the
 * patient (app/lab/print).
 * Tell the patient (request 323): once every result is in, the lab
 * scientist can send the outpatient a "results ready" message the same day.
 *
 * Never: show the patient's medical history here. The lab sees the
 * patient's name and number, the tests and the note, and nothing else.
 *
 * Its pieces are in _parts/ (request 363, 2026-12-23).
 */
'use client'
import { Suspense, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import PatientPicker from '../_parts/PatientPicker'
import styles from '../_parts/lab.module.css'
import resultStyles from '../_parts/results.module.css'
import AppShell from '@/components/shell/AppShell'
import Icon from '@/components/shell/Icon'
import {
  addResult,
  getLabRequest,
  loadRequestResults,
  recordResults,
  type LabRequest,
  type ResultItem,
} from '@/lib/lab/lab'
import { findLabTest } from '@/lib/lab/catalogue'
import { choiceKey, loadAddedChoices, saveAddedChoice } from '@/lib/lab/addedChoices'
import { boxesLeft, sentBoxes } from '@/lib/lab/sentBoxes'
import { HOURS_24, useDraft } from '@/lib/drafts/drafts'
import DraftBack from '@/components/drafts/DraftBack'
import { uploadFile, type ReadyFile } from '@/lib/lab/files'
import type { PatientResult } from '@/lib/patients/patients'
import { useRightPage } from '@/lib/auth/routes'
import { useAuth } from '@/lib/auth/session'
import { type Line, sameTest, type DraftLine, resultText } from './_parts/draftLines'
import { EarlierResults } from './_parts/EarlierResults'
import { ResultLine } from './_parts/ResultLine'
import { ResultSaved } from './_parts/ResultSaved'

function EnterResults() {
  const auth = useAuth()
  useRightPage(auth.status, '/lab/result/')
  const params = useSearchParams()
  const requestId = Number(params.get('r')) || null
  const { client, staff } = auth

  const [request, setRequest] = useState<LabRequest | null | undefined>(undefined)
  const [walkIn, setWalkIn] = useState<PatientResult | null>(null)
  const [lines, setLines] = useState<Line[]>([{ test: '', result: '', values: {} }])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  // A request part sent before: the tests that already have a result.
  const [sentBefore, setSentBefore] = useState<string[]>([])
  // After saving: the tests still pending (request 240h).
  const [stillPending, setStillPending] = useState<string[]>([])
  // Counts up when a result is cancelled, so the boxes are read again.
  const [reload, setReload] = useState(0)

  // Words the Laboratory added with Other inside a test's box, kept for
  // everybody (request 209e): "test|box" to the words.
  const [added, setAdded] = useState<Record<string, string[]>>({})
  useEffect(() => {
    if (!client || auth.status !== 'ready') return
    let current = true
    loadAddedChoices(client).then((found) => {
      if (current) setAdded(found)
    })
    return () => {
      current = false
    }
  }, [client, auth.status])

  // Save words typed with Other inside a box, then use them.
  async function addChoice(index: number, test: string, box: string, words: string) {
    setValue(index, box, words)
    if (!client) return
    const saved = await saveAddedChoice(client, test, box, words)
    if (saved) {
      const key = choiceKey(test, box)
      setAdded((all) => ({ ...all, [key]: [...(all[key] ?? []), saved] }))
    }
  }

  // ===== 1. The request, when there is one: one box per test =====
  useEffect(() => {
    if (!client || !requestId || auth.status !== 'ready') return
    let current = true
    Promise.all([getLabRequest(client, requestId), loadRequestResults(client, requestId)]).then(
      ([found, earlier]) => {
        if (!current) return
        setRequest(found)
        if (!found) return
        // A box for each test without its whole result yet (all of them, the
        // first time). A finished request keeps a box for every test, to
        // correct. A test sent with boxes left is still open (request 309c).
        const kept = earlier.filter((one) => !one.voided_at)
        const resultsFor = (test: string) => kept.filter((one) => sameTest(one.test, test))
        setSentBefore(
          found.status === 'completed'
            ? []
            : found.tests.filter((test) => resultsFor(test).length > 0),
        )
        const open =
          found.status === 'completed'
            ? found.tests
            : found.tests.filter((test) => !resultsFor(test).some((one) => !one.boxes_left))
        setLines((before) =>
          open.map((test) => {
            const menu = findLabTest(test)
            const sent = menu
              ? sentBoxes(
                  menu,
                  resultsFor(test).map((one) => one.result),
                )
              : {}
            // Read again after a cancel: what was typed stays, except a box
            // that now shows as sent.
            const typed = before.find((line) => line.test === test)
            const values = Object.fromEntries(
              Object.entries(typed?.values ?? {}).filter(([box]) => !sent[box]),
            )
            return {
              test,
              result: typed?.result ?? '',
              values,
              file: typed?.file,
              sent,
              later: typed?.later ?? null,
            }
          }),
        )
      },
    )
    return () => {
      current = false
    }
  }, [client, requestId, auth.status, reload])

  // ===== 1b. Drafts: what is typed stays on this device (request 309a) =====
  // Named after the request, or after the patient for a walk in. Looked for
  // only once the boxes are there, so a found draft is put into them.
  const draftLines = useMemo<DraftLine[]>(
    () => lines.map(({ test, result, values, later }) => ({ test, result, values, later })),
    [lines],
  )
  const draft = useDraft<DraftLine[]>({
    staffId: staff?.id,
    name: requestId ? (request ? `lab-r${request.id}` : null) : walkIn ? `lab-w${walkIn.id}` : null,
    value: draftLines,
    // The Lab's draft lasts 24 hours (request 309a).
    keepFor: HOURS_24,
    isEmpty: (kept) =>
      kept.every(
        (line) =>
          !line.result.trim() &&
          !Object.values(line.values).some((value) => value.trim()) &&
          (requestId ? true : !line.test.trim()),
      ),
    restore: (kept) => {
      if (requestId) {
        // A request: into the boxes of the same test, never into a box
        // already sent.
        setLines((all) =>
          all.map((line) => {
            const found = kept.find((one) => one.test === line.test)
            if (!found) return line
            const values = Object.fromEntries(
              Object.entries(found.values).filter(([box]) => !line.sent?.[box]),
            )
            return { ...line, result: found.result, values, later: found.later ?? null }
          }),
        )
      } else {
        setLines(kept.map((one) => ({ ...one, values: one.values ?? {} })))
      }
    },
  })

  if (auth.status !== 'ready' || !client || !staff) return null

  // ===== 2. Save =====
  // Each test sent needs typed words or an attached file (or both).
  // A request: the tests filled in are sent, at least one; the rest stay
  // pending (request 240h). A finished request is corrected the same way
  // (request 214). A walk in needs every line it has.
  const correcting = Boolean(request && request.status === 'completed')
  const filled = (line: Line) => line.test.trim().length >= 2 && (resultText(line) || line.file)
  // The boxes of a menu test neither sent before nor filled now.
  const left = (line: Line) => {
    const menu = findLabTest(line.test)
    return menu ? boxesLeft(menu, line.sent ?? {}, line.values) : []
  }
  // Part of a test sent now, with boxes still empty: the Lab says whether
  // the rest come later (request 309c).
  const asking = (line: Line) =>
    Boolean(request && !correcting && filled(line) && findLabTest(line.test) && left(line).length)
  const unanswered = lines.filter((line) => asking(line) && line.later == null)
  const complete = request ? lines.some(filled) : lines.every(filled)
  // The tests that stay pending after this send, named under the button:
  // not filled, or with the rest of their boxes to come.
  const pending =
    request && !correcting
      ? lines
          .filter((line) => !filled(line) || (asking(line) && line.later === true))
          .map((line) => line.test)
      : []
  // A walk in: the lines still without details.
  const missing = request
    ? []
    : lines.filter((line) => !filled(line)).map((line) => line.test || 'A test')
  const patientName = request?.patient?.full_name ?? walkIn?.full_name ?? ''
  const patientNumber = request?.patient?.patient_number ?? walkIn?.patient_number ?? ''

  async function save() {
    if (!client) return
    setBusy(true)
    setError(null)
    // First the files, one by one; then the results that point at them.
    const items: ResultItem[] = []
    for (const line of lines) {
      // Not filled in: pending (a request), or nothing to add (a correction).
      if (request && !filled(line)) continue
      const item: ResultItem = {
        test: line.test.trim(),
        result: resultText(line) || 'See the attached file.',
      }
      // The rest of this test's boxes come later (request 309c).
      if (asking(line) && line.later === true) item.boxes_left = true
      if (line.file) {
        const sent = await uploadFile(client, line.file)
        if (typeof sent === 'string') {
          setBusy(false)
          setError(`${line.test}: ${sent}`)
          return
        }
        item.file_key = sent.key
        item.file_name = line.file.name
        item.file_type = line.file.type
        item.file_size = line.file.size
      }
      items.push(item)
    }
    let problem: string | null = null
    if (correcting && request) {
      // Each added or corrected result on its own.
      for (const item of items) {
        problem = await addResult(client, request.id, item)
        if (problem) break
      }
    } else {
      problem = await recordResults(
        client,
        request ? request.id : null,
        request ? null : (walkIn?.id ?? null),
        items,
      )
    }
    setBusy(false)
    if (problem) {
      setError(problem)
      return
    }
    draft.clear()
    setStillPending(pending)
    setSaved(true)
  }

  // The rest later, or leave them empty (request 309c).
  function setLater(index: number, later: boolean) {
    setLines((all) => all.map((line, at) => (at === index ? { ...line, later } : line)))
  }

  function change(index: number, part: 'test' | 'result', value: string) {
    setLines((all) =>
      all.map((line, at) => {
        if (at !== index) return line
        // A new test starts with empty boxes, so one test's answer (such as
        // AA for Genotype) never shows in another test's box (request 209c).
        if (part === 'test' && value !== line.test)
          return { ...line, test: value, values: {}, later: null }
        return { ...line, [part]: value }
      }),
    )
  }

  function setValue(index: number, box: string, value: string) {
    setLines((all) =>
      all.map((line, at) =>
        at === index ? { ...line, values: { ...line.values, [box]: value } } : line,
      ),
    )
  }

  function setFile(index: number, file: ReadyFile | undefined) {
    setLines((all) => all.map((line, at) => (at === index ? { ...line, file } : line)))
  }

  // The patient whose results were just saved.
  const donePatientId = request ? request.patient_id : (walkIn?.id ?? null)
  const notLab = !staff.can_lab
  // A finished request can be corrected too: add a missed or corrected result.
  // Paid or not (request 232, 2026-11-20): never a cancelled one.
  const ready = request
    ? request.status === 'awaiting_test' ||
      request.status === 'awaiting_payment' ||
      request.status === 'completed'
    : Boolean(walkIn)

  return (
    <AppShell>
      <div className={styles.page}>
        <h2>{requestId ? 'Enter results' : 'Add a lab result'}</h2>

        {notLab ? (
          <p className={styles.muted}>Lab results are entered by the Laboratory.</p>
        ) : saved ? (
          // ----- Done -----
          <ResultSaved
            patientName={patientName}
            stillPending={stillPending}
            request={request}
            client={client}
            donePatientId={donePatientId}
          />
        ) : requestId && request === undefined ? (
          <p className={styles.muted}>Loading the request…</p>
        ) : requestId && request === null ? (
          <p className={styles.muted}>This request was not found.</p>
        ) : !requestId && !walkIn ? (
          <PatientPicker client={client} onPick={setWalkIn} />
        ) : (
          <div className={styles.card}>
            {/* ----- The patient, and the note from the person who asked ----- */}
            <div className={styles.sectionHead}>
              <i>
                <Icon name="lab" size={20} />
              </i>
              <div>
                <b>{patientName}</b>
                <small>
                  {patientNumber}
                  {request?.requester ? ` · asked by ${request.requester.full_name}` : ''}
                </small>
              </div>
            </div>
            {request?.note ? <p className={styles.muted}>Note: {request.note}</p> : null}
            {draft.restoredAt ? (
              <DraftBack
                savedAt={draft.restoredAt}
                what="lab results"
                onContinue={draft.keep}
                onDiscard={() => {
                  draft.clear()
                  setLines((all) =>
                    all.map((line) => ({
                      ...line,
                      result: '',
                      values: {},
                      later: null,
                      ...(requestId ? {} : { test: '' }),
                    })),
                  )
                }}
              />
            ) : null}
            {/* Not paid yet: the result can still be entered (request 232). */}
            {request && request.status === 'awaiting_payment' ? (
              <p className={styles.muted}>Not paid yet. The Front Desk will take the payment.</p>
            ) : null}
            {request && (request.status === 'completed' || sentBefore.length > 0) ? (
              <EarlierResults
                client={client}
                requestId={request.id}
                partial={request.status !== 'completed'}
                onCancelled={() => setReload((count) => count + 1)}
              />
            ) : null}

            {/* ----- One box per test ----- */}
            {ready
              ? lines.map((line, index) => (
                  <ResultLine
                    key={index}
                    index={index}
                    request={request}
                    line={line}
                    change={change}
                    client={client}
                    added={added}
                    setValue={setValue}
                    addChoice={addChoice}
                    setFile={setFile}
                    asking={asking}
                    left={left}
                    setLater={setLater}
                  />
                ))
              : null}
            {ready && !request ? (
              <button
                className={styles.button}
                onClick={() => setLines((all) => [...all, { test: '', result: '', values: {} }])}
                disabled={lines.length >= 20}
              >
                Add another test
              </button>
            ) : null}

            {error ? <p className={styles.error}>{error}</p> : null}
            {ready && missing.length > 0 ? (
              <p className={resultStyles.warning}>
                Add the details for {missing.join(', ')} before Result ready.
              </p>
            ) : null}
            {/* A request: what stays pending if sent now (request 240h). */}
            {ready && complete && pending.length > 0 ? (
              <p className={styles.muted}>
                Pending after this: {pending.join(', ')}. Send them when they are ready.
              </p>
            ) : null}
            {ready && unanswered.length > 0 ? (
              <p className={resultStyles.warning}>
                Choose for {unanswered.map((line) => line.test).join(', ')}: send the rest later, or
                leave them empty.
              </p>
            ) : null}
            {ready && request && !complete ? (
              <p className={styles.muted}>Type the results that are ready, then send them.</p>
            ) : null}
            {ready ? (
              <button
                className={`${styles.button} ${styles.primary}`}
                onClick={save}
                disabled={!complete || unanswered.length > 0 || busy}
              >
                {busy
                  ? 'Saving…'
                  : correcting
                    ? 'Add to the record'
                    : pending.length > 0
                      ? 'Send these results'
                      : 'Result ready'}
              </button>
            ) : null}
          </div>
        )}
      </div>
    </AppShell>
  )
}

// The address is read in the browser, so the page waits for it.
export default function EnterResultsPage() {
  return (
    <Suspense fallback={null}>
      <EnterResults />
    </Suspense>
  )
}
