/*
 * admin/_parts/SettingsTab.tsx: the hospital's switches (request 354,
 * 2026-12-21). Today one: Immunisation.
 *
 * Why: Anthony, 2026-12-21: not every hospital gives vaccines. Switched off,
 * the baby's vaccines, their admin list and their reminder messages are
 * hidden, and the database refuses them. Switched on, they all appear. The
 * two vaccine messages keep their own On/Off in Automations, so switching
 * Immunisation on never sends anything by itself.
 *
 * Never: change the switch without the floating window asking first.
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import FloatingWindow from '@/components/confirm/FloatingWindow'
import windowStyles from '@/components/confirm/FloatingWindow.module.css'
import { setFeature, useFeature } from '@/lib/features/features'
import styles from './admin.module.css'

// ===== 1. The tab =====
export default function SettingsTab({
  client,
  onChanged,
}: {
  client: SupabaseClient
  onChanged: () => void
}) {
  const { on, change } = useFeature(client, 'immunisation')
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  async function flip() {
    if (on === null) return
    setBusy(true)
    setProblem(null)
    const answer = await setFeature(client, 'immunisation', !on)
    setBusy(false)
    if (answer) {
      setProblem(answer)
      return
    }
    setAsking(false)
    await change()
    onChanged()
  }

  return (
    <div className={styles.list}>
      <article className={styles.card}>
        <h3>Immunisation</h3>
        <p className={styles.muted}>
          The baby&apos;s vaccines on the record, the vaccine list for each visit, and the two
          vaccine reminder messages. Switch it on only if this hospital gives vaccines.
        </p>
        <p>
          <b>{on === null ? 'Loading…' : on ? 'On' : 'Off'}</b>
        </p>
        <div className={styles.buttons}>
          <button
            type="button"
            className={on ? styles.button : `${styles.button} ${styles.primary}`}
            disabled={on === null}
            onClick={() => {
              setProblem(null)
              setAsking(true)
            }}
          >
            {on ? 'Switch off' : 'Switch on'}
          </button>
        </div>
      </article>
      {asking ? (
        <FloatingWindow
          title={on ? 'Switch Immunisation off?' : 'Switch Immunisation on?'}
          why={
            on
              ? 'The vaccines disappear from the baby’s record and from Admin, and no vaccine reminder is worked out. What was recorded is kept.'
              : 'The vaccines appear on the baby’s record and in Admin. The two vaccine messages stay off until you switch each one on in Automations.'
          }
          onClose={() => setAsking(false)}
        >
          {problem ? <p className={styles.error}>{problem}</p> : null}
          <div className={windowStyles.buttons}>
            <button type="button" className={windowStyles.button} onClick={() => setAsking(false)}>
              Cancel
            </button>
            <button
              type="button"
              className={`${windowStyles.button} ${windowStyles.primary}`}
              disabled={busy}
              onClick={() => void flip()}
            >
              {busy ? 'Saving…' : on ? 'Switch off' : 'Switch on'}
            </button>
          </div>
        </FloatingWindow>
      ) : null}
    </div>
  )
}
