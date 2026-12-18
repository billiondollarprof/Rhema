/*
 * automations/_parts/SendNow.tsx: on the testing site only, the admin's
 * "Send waiting messages now" (request 337).
 *
 * Why: Anthony, 2026-12-16, to test messages before the hospital's number
 * is ready: queue a message, then send it at once. The live site sends on
 * its timer every 2 hours; the testing site has no timer.
 *
 * How: asks the Worker whether this site offers it (only the testing site
 * does), and shows nothing otherwise. Pressing it runs the timer's work
 * once. The Worker sends only to the numbers on the testing list, at any
 * hour (2026-12-18), and only for the admin.
 *
 * Never: show on the live site.
 */
'use client'

import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import styles from '../automations.module.css'

// The Worker's line for the log, in words for the admin.
function resultWords(result: string | undefined): string {
  if (!result) return 'That did not go. Check the internet and try again.'
  // Only the start of the line: the reasons in brackets after a message
  // (for example "SMS not set up") must not be read as the whole answer.
  if (result.startsWith('Messages: night')) return 'Messages go only between 8 am and 8 pm.'
  if (result.startsWith('Messages: no WhatsApp or SMS key'))
    return 'WhatsApp is not connected on the testing site yet.'
  if (result === 'not_set_up' || result.startsWith('Messages: not set up'))
    return 'Messages are not set up on the testing site yet.'
  if (result === 'not_allowed') return 'Only the admin can do this.'
  return result.replace(/^Messages: /, 'Done: ')
}

export default function SendNow({
  client,
  onSent,
}: {
  client: SupabaseClient
  onSent: () => void
}) {
  const [offered, setOffered] = useState(false)
  const [busy, setBusy] = useState(false)
  const [answer, setAnswer] = useState<string | null>(null)

  // ===== 1. Only where the Worker says so (the testing site) =====
  useEffect(() => {
    let current = true
    fetch('/api/messages/run-now')
      .then((response) => (response.ok ? response.json() : null))
      .then((found: { testing?: boolean } | null) => {
        if (current && found?.testing) setOffered(true)
      })
      .catch(() => undefined)
    return () => {
      current = false
    }
  }, [])

  // ===== 2. Send what is waiting =====
  async function sendNow() {
    setBusy(true)
    setAnswer(null)
    const { data } = await client.auth.getSession()
    const token = data.session?.access_token
    if (!token) {
      setBusy(false)
      setAnswer('Please sign in again.')
      return
    }
    try {
      const response = await fetch('/api/messages/run-now', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      })
      const found = (await response.json().catch(() => ({}))) as { result?: string }
      setAnswer(resultWords(found.result))
      onSent()
    } catch {
      setAnswer('That did not go. Check the internet and try again.')
    }
    setBusy(false)
  }

  if (!offered) return null
  return (
    <section className={styles.group} aria-label="Testing site">
      <h3>Testing site</h3>
      <p className={styles.muted}>
        The live site sends waiting messages every 2 hours. Here, send them now. Only the phones on
        the testing list get them.
      </p>
      <div className={styles.actions}>
        <button
          type="button"
          className={`${styles.button} ${styles.primary}`}
          disabled={busy}
          onClick={() => void sendNow()}
        >
          {busy ? 'Sending…' : 'Send waiting messages now'}
        </button>
      </div>
      {answer ? <p className={styles.muted}>{answer}</p> : null}
    </section>
  )
}
