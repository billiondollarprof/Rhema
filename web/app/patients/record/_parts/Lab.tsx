/*
 * record/_parts/Lab.tsx: the lab part of the patient's record: tests still
 * waiting, and every result, newest first (request 115).
 *
 * Why: Anthony, 2026-10-30: "The results should just be part of the
 * patient's record/med history." A result is here the moment the lab saves
 * it, for every doctor, nurse and matron who opens the record. Request lab
 * opens with this patient already chosen.
 *
 * A result with an attached printout (slice 2) has an "Open attached file"
 * button; the Worker asks the database before it hands the file over.
 *
 * A value outside its normal range shows an arrow and High or Low beside
 * it (request 219c, number 3; lib/lab/ranges.ts).
 *
 * Never: show a result anywhere outside the opened record. Opening the
 * record is what puts the reading in the activity log.
 */
'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import Line from './Line'
import Section, { EmptyLine } from './Section'
import styles from './record.module.css'
import lineStyles from './lines.module.css'
import chartStyles from './chart.module.css'
import { STATUS_WORDS, loadPatientLab, type LabRequest, type LabResult } from '@/lib/lab/lab'
import { when } from '@/lib/record/record'
import { openFile } from '@/lib/lab/files'
import { markOf } from '@/lib/lab/ranges'

export default function LabSection({
  client,
  patientId,
  sex = null,
  saved,
}: {
  client: SupabaseClient
  patientId: number
  // For the ranges that differ for men and women.
  sex?: string | null
  // The results kept on the device for no network (request 224).
  saved?: { results: LabResult[]; open: LabRequest[] }
}) {
  // fresh: a test is waiting, or a result came in within a day. Then the
  // section opens by itself.
  const [lab, setLab] = useState<{
    results: LabResult[]
    open: LabRequest[]
    fresh: boolean
  } | null>(saved ? { ...saved, fresh: false } : null)

  useEffect(() => {
    let current = true
    loadPatientLab(client, patientId).then((found) => {
      if (!current) return
      // Nothing came back but the device copy has results: the network is
      // down, so the copy stays.
      if (saved && found.results.length + found.open.length === 0) return
      const dayAgo = Date.now() - 24 * 60 * 60 * 1000
      // An expired test (request 228a) is not waiting, so it does not count.
      const fresh =
        found.open.some((request) => !request.expired_at) ||
        found.results.some((result) => new Date(result.recorded_at).getTime() > dayAgo)
      setLab({ ...found, fresh })
    })
    return () => {
      current = false
    }
    // saved is the copy at the moment the record opened; read once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, patientId])

  const count = lab ? lab.results.length + lab.open.length : undefined
  const fresh = Boolean(lab?.fresh)

  // Arriving from "Lab results ready" (the address ends #lab): bring the
  // section into view once it has loaded.
  useEffect(() => {
    if (lab && window.location.hash === '#lab') {
      document.getElementById('lab')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [lab])

  return (
    <div id="lab" className={lineStyles.anchor}>
      <Section key={fresh ? 'fresh' : 'old'} title="Lab results" count={count} open={fresh}>
        <div className={styles.actions}>
          <Link className={lineStyles.small} href={`/lab/request/?p=${patientId}`}>
            Request lab
          </Link>
        </div>
        {lab === null ? <EmptyLine text="Loading…" /> : null}
        {lab && count === 0 ? <EmptyLine text="No lab tests yet." /> : null}

        {/* ----- Still waiting ----- */}
        {(lab?.open ?? []).map((request) => (
          <Line
            key={`open-${request.id}`}
            what={<b>{request.tests.join(', ')}</b>}
            status={
              // Not paid within 72 hours, never tested: grey (request 228a).
              request.expired_at ? (
                <span className={`${lineStyles.pill} ${lineStyles.grey}`}>Expired, not paid</span>
              ) : request.results_at ? (
                // Some results sent, below; the rest pending (request 240h).
                <span className={`${lineStyles.pill} ${lineStyles.orange}`}>Pending results</span>
              ) : (
                <span className={`${lineStyles.pill} ${lineStyles.orange}`}>
                  {/* Request 219c, number 4: the Laboratory has the sample. */}
                  {request.sample_taken_at && request.status === 'awaiting_test'
                    ? `Sample taken ${when(request.sample_taken_at)}`
                    : STATUS_WORDS[request.status]}
                </span>
              )
            }
            meta={`Asked by ${request.requester?.full_name ?? 'staff'} · ${when(request.requested_at)}`}
            voided={null}
          />
        ))}

        {/* ----- Results ----- */}
        {(lab?.results ?? []).map((result) => (
          <Line
            key={result.id}
            what={<b>{result.test}</b>}
            status={<span className={`${lineStyles.pill} ${lineStyles.green}`}>Result</span>}
            meta={`${result.recorder?.full_name ?? 'Laboratory'} · ${when(result.recorded_at)}`}
            voided={null}
          >
            <ResultLines text={result.result} sex={sex} />
            {result.file_key ? (
              <OpenFile client={client} fileKey={result.file_key} name={result.file_name} />
            ) : null}
          </Line>
        ))}
      </Section>
    </div>
  )
}

// ===== A result, one line at a time, with High or Low where it is out of range =====
function ResultLines({ text, sex }: { text: string; sex: string | null }) {
  return (
    <div className={lineStyles.resultText}>
      {text.split('\n').map((line, at) => {
        const mark = markOf(line, sex)
        return (
          <div key={at} className={mark ? chartStyles.resultOut : undefined}>
            {line}
            {mark ? (
              <span className={chartStyles.resultMark}>
                {mark === 'high' ? ' ↑ High' : ' ↓ Low'}
              </span>
            ) : null}
          </div>
        )
      })}
    </div>
  )
}

// ===== The attached printout, opened in a new tab =====
// The database decides, through the Worker, whether this person may see it.
function OpenFile({
  client,
  fileKey,
  name,
}: {
  client: SupabaseClient
  fileKey: string
  name: string | null
}) {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  async function open() {
    setBusy(true)
    setProblem(null)
    const failed = await openFile(client, fileKey)
    setBusy(false)
    setProblem(failed)
  }

  return (
    <div className={styles.actions}>
      <button className={lineStyles.small} onClick={open} disabled={busy}>
        {busy ? 'Opening…' : `Open attached file${name ? `: ${name}` : ''}`}
      </button>
      {problem ? <span className={styles.error}>{problem}</span> : null}
    </div>
  )
}
