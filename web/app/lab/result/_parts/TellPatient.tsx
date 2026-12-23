/*
 * Tell the patient the result is ready.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: put the result itself in the message.
 */
'use client'

import type { SupabaseClient } from '@supabase/supabase-js'
import { useState } from 'react'
import styles from '../../_parts/lab.module.css'
import { tellResultReady } from '@/lib/lab/tell'

// ===== Tell the patient the results are ready (request 323) =====
// One message a day at most; the database says why when none is sent (in
// the hospital, no phone, messages stopped, or switched off).
export function TellPatient({ client, requestId }: { client: SupabaseClient; requestId: number }) {
  const [busy, setBusy] = useState(false)
  const [answer, setAnswer] = useState<string | null>(null)
  if (answer) return <p className={styles.muted}>{answer}</p>
  return (
    <div className={styles.buttons}>
      <button
        type="button"
        className={styles.button}
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          setAnswer(await tellResultReady(client, requestId))
          setBusy(false)
        }}
      >
        {busy ? 'Sending…' : 'Tell the patient the results are ready'}
      </button>
    </div>
  )
}
