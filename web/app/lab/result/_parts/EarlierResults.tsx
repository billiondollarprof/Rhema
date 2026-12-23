/*
 * The patient's earlier results, under the form.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: change a saved result without a reason.
 */
'use client'

import type { SupabaseClient } from '@supabase/supabase-js'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import styles from '../../_parts/lab.module.css'
import resultStyles from '../../_parts/results.module.css'
import PinWindow from '@/components/confirm/PinWindow'
import { cancelResult, loadRequestResults, type RequestResult } from '@/lib/lab/lab'

// ===== 5. Results already on a finished request, each can be cancelled =====
// A wrong result is cancelled with a reason and the person's PIN (request
// 334); it stays in the record crossed out. The correct one is added with the boxes below (request 214).
export function EarlierResults({
  client,
  requestId,
  partial = false,
  onCancelled,
}: {
  client: SupabaseClient
  requestId: number
  // Some tests sent, the rest pending (request 240h).
  partial?: boolean
  // A result was cancelled: the boxes above are read again (request 309c).
  onCancelled?: () => void
}) {
  const [results, setResults] = useState<RequestResult[] | null>(null)
  const [cancelling, setCancelling] = useState<number | null>(null)
  const [reason, setReason] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  // The reason is typed: the PIN window is open for this result (request 334).
  const [pinFor, setPinFor] = useState<number | null>(null)

  useEffect(() => {
    let current = true
    loadRequestResults(client, requestId).then((found) => {
      if (current) setResults(found)
    })
    return () => {
      current = false
    }
  }, [client, requestId])

  // The reason first, then the PIN window.
  function askPin(id: number) {
    if (reason.trim().length < 2) {
      setProblem('Give a short reason.')
      return
    }
    setProblem(null)
    setPinFor(id)
  }

  async function cancelled() {
    setPinFor(null)
    setCancelling(null)
    setReason('')
    setProblem(null)
    setResults(await loadRequestResults(client, requestId))
    onCancelled?.()
  }

  return (
    <div className={resultStyles.earlier}>
      <p className={styles.good}>
        {partial
          ? 'Sent already, and in the record. The tests below are still pending.'
          : 'These results are in the record. To correct one, cancel it with a reason, then add the right one below.'}
      </p>
      {/* On paper for the patient (request 309b). */}
      <div className={styles.buttons}>
        <Link className={styles.button} href={`/lab/print/?r=${requestId}`}>
          Print results
        </Link>
      </div>
      {results === null ? <p className={styles.muted}>Loading the results…</p> : null}
      {(results ?? []).map((line) => (
        <div key={line.id} className={resultStyles.earlierLine}>
          <div className={line.voided_at ? resultStyles.cancelled : undefined}>
            <b>{line.test}</b>
            <span className={resultStyles.resultLines}>{line.result}</span>
            {line.voided_at ? <small>Cancelled: {line.void_reason}</small> : null}
          </div>
          {!line.voided_at && cancelling !== line.id ? (
            <button className={styles.button} onClick={() => setCancelling(line.id)}>
              Cancel this result
            </button>
          ) : null}
          {cancelling === line.id ? (
            <div className={styles.row}>
              <input
                className={styles.input}
                aria-label={`Why ${line.test} is cancelled`}
                placeholder="Why, e.g. wrong sample read"
                maxLength={300}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
              <button className={styles.button} onClick={() => askPin(line.id)}>
                Cancel it
              </button>
              <button className={styles.button} onClick={() => setCancelling(null)}>
                Keep
              </button>
            </div>
          ) : null}
        </div>
      ))}
      {problem ? <p className={styles.error}>{problem}</p> : null}
      {pinFor !== null ? (
        <PinWindow
          title="Cancel this result?"
          why="It stays in the record, crossed out, with your reason and your name. Add the right result below."
          action="Yes, cancel it"
          danger
          keepWords="Keep it"
          run={(pin) => cancelResult(client, pinFor, reason, pin)}
          onDone={() => void cancelled()}
          onCancel={() => setPinFor(null)}
        />
      ) : null}
    </div>
  )
}
