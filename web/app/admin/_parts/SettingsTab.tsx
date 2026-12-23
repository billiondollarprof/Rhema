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
import Link from 'next/link'
import type { SupabaseClient } from '@supabase/supabase-js'
import FloatingWindow from '@/components/confirm/FloatingWindow'
import windowStyles from '@/components/confirm/FloatingWindow.module.css'
import { setFeature, useFeature } from '@/lib/features/features'
import styles from './admin.module.css'
import activityStyles from './activity.module.css'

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
  // After switching on, the window offers the reminder messages (request 354).
  const [justOn, setJustOn] = useState(false)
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
    await change()
    onChanged()
    setAsking(false)
    // It was off a moment ago, so it is on now: offer the reminder messages.
    if (!on) setJustOn(true)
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
        {on ? (
          <p className={styles.muted}>
            Reminder messages to mothers are separate. To send them, open{' '}
            <Link className={activityStyles.tapLink} href="/automations/">
              Automations →
            </Link>{' '}
            and switch on the two baby vaccine messages.
          </p>
        ) : null}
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
              : 'The vaccines appear on the baby’s record and in Admin.'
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
      {justOn ? (
        <FloatingWindow
          title="Immunisation is on"
          why="Mothers can get a message the day before each baby vaccine, and another if one is missed. These are two messages in Automations. They stay off until you switch them on there."
          onClose={() => setJustOn(false)}
        >
          <div className={windowStyles.buttons}>
            <button type="button" className={windowStyles.button} onClick={() => setJustOn(false)}>
              Not now
            </button>
            <Link
              href="/automations/"
              className={`${windowStyles.button} ${windowStyles.primary} ${windowStyles.linkButton}`}
            >
              Go to Automations →
            </Link>
          </div>
        </FloatingWindow>
      ) : null}
    </div>
  )
}
