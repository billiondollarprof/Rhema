/*
 * website/_parts/Platform.tsx: the button to the posting platform (request
 * 340).
 *
 * Why: Anthony, 2026-12-16: the matron posts the hospital's videos with a
 * posting platform (Buffer, chosen 2026-12-17), so its address is kept
 * here, one tap away. It opens in a new tab.
 *
 * Never: keep a password or a key for it. Only its web address.
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import styles from '../website.module.css'
import { setPlatform } from '@/lib/website/website'

// The usual address, offered as one tap (CLAUDE.md section 7, pick never type).
const BUFFER = 'https://publish.buffer.com/'

export default function Platform({
  client,
  saved,
  onSaved,
}: {
  client: SupabaseClient
  saved: string | null
  onSaved: () => void
}) {
  const [changing, setChanging] = useState(false)
  const [address, setAddress] = useState(saved ?? BUFFER)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  // ===== 1. Save the address =====
  async function save(chosen: string) {
    setBusy(true)
    setProblem(null)
    const answer = await setPlatform(client, chosen)
    setBusy(false)
    if (answer) {
      setProblem(answer)
      return
    }
    setChanging(false)
    onSaved()
  }

  // ===== 2. The button, or the address to change =====
  return (
    <section className={styles.group} aria-label="Posting platform">
      <h3>Posting platform</h3>
      <p className={styles.muted}>
        Post the hospital’s videos to TikTok, Instagram and Facebook from one place.
      </p>
      {saved && !changing ? (
        <div className={styles.actions}>
          <a
            className={`${styles.button} ${styles.primary}`}
            href={saved}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open Buffer
          </a>
          <button type="button" className={styles.button} onClick={() => setChanging(true)}>
            Change the address
          </button>
        </div>
      ) : (
        <div className={styles.form}>
          {!saved ? (
            <div className={styles.actions}>
              <button
                type="button"
                className={`${styles.button} ${styles.primary}`}
                disabled={busy}
                onClick={() => void save(BUFFER)}
              >
                Use Buffer
              </button>
            </div>
          ) : null}
          <label className={styles.label} htmlFor="platform-address">
            {saved ? 'The address' : 'Or another address'}
          </label>
          <input
            id="platform-address"
            className={styles.input}
            inputMode="url"
            maxLength={500}
            value={address}
            onChange={(event) => setAddress(event.target.value)}
          />
          {problem ? <p className={styles.problem}>{problem}</p> : null}
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.button}
              disabled={busy}
              onClick={() => void save(address)}
            >
              {busy ? 'Saving…' : 'Save the address'}
            </button>
            {saved ? (
              <button
                type="button"
                className={styles.button}
                disabled={busy}
                onClick={() => {
                  setAddress(saved)
                  setProblem(null)
                  setChanging(false)
                }}
              >
                Cancel
              </button>
            ) : null}
          </div>
        </div>
      )}
    </section>
  )
}
