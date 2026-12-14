/*
 * automations/_parts/MessageKinds.tsx: the messages that send themselves to
 * patients, each with when it goes, how it goes first, and (for the admin)
 * On or Off and the last 7 days.
 *
 * Why: Anthony, 2026-12-14 (request 317): the 4 messages first, antenatal
 * reminder, appointment reminder, birthday and the 3 day check-in; "the one
 * that is going to fall under marketing... we are just going to use SMS for
 * only that one, so that the cost remain low for the hospital."
 *
 * How: every message starts Off. The admin switches one On once its
 * WhatsApp template is approved by Meta; that asks first, in the floating
 * window, because it starts sending to every patient who is due. WhatsApp
 * or SMS first is one tap. Anybody else sees the list, read only.
 *
 * Never: switch a message on without the window.
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import FloatingWindow from '@/components/confirm/FloatingWindow'
import windowStyles from '@/components/confirm/FloatingWindow.module.css'
import Icon from '@/components/shell/Icon'
import { setKind, WHEN, type Counts, type Kind } from './data'
import styles from '../automations.module.css'

const ICONS: Record<string, string> = {
  antenatal_tomorrow: 'heart',
  antenatal_today: 'heart',
  appointment_tomorrow: 'calendar',
  appointment_today: 'calendar',
  check_in: 'msg',
  birthday: 'cake',
}

// ===== 1. The list =====
export default function MessageKinds({
  client,
  kinds,
  counts,
  isAdmin,
  onChanged,
}: {
  client: SupabaseClient
  kinds: Kind[]
  counts: Counts[] | null
  isAdmin: boolean
  onChanged: () => void
}) {
  const [asking, setAsking] = useState<Kind | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<{ key: string; words: string } | null>(null)

  async function save(kind: Kind, on: boolean, channel: 'whatsapp' | 'sms') {
    setBusy(true)
    setProblem(null)
    const failed = await setKind(client, kind.key, on, channel)
    setBusy(false)
    if (failed) setProblem({ key: kind.key, words: failed })
    else {
      setAsking(null)
      onChanged()
    }
  }

  return (
    <section className={styles.group} aria-label="Messages to patients">
      <h3>Messages to patients</h3>
      <div className={styles.grid}>
        {kinds.map((kind) => {
          const count = counts?.find((c) => c.kind === kind.key)
          return (
            <article key={kind.key} className={styles.card}>
              <div className={styles.cardTop}>
                <span className={styles.icon}>
                  <Icon name={ICONS[kind.key] ?? 'msg'} size={20} />
                </span>
                <b>{kind.title}</b>
                <span className={kind.switched_on ? styles.on : styles.off}>
                  {kind.switched_on ? 'On' : 'Off'}
                </span>
              </div>
              <dl className={styles.rule}>
                <div>
                  <dt>When</dt>
                  <dd>{WHEN[kind.key] ?? ''} At about 8 am.</dd>
                </div>
                <div>
                  <dt>How</dt>
                  <dd>
                    {kind.channel === 'whatsapp'
                      ? 'WhatsApp first. By SMS at once if WhatsApp cannot deliver it.'
                      : 'By SMS only, to keep the cost low.'}
                  </dd>
                </div>
              </dl>

              {/* ===== 2. The admin's controls ===== */}
              {isAdmin ? (
                <>
                  <div
                    className={styles.pick}
                    role="group"
                    aria-label={`How ${kind.title} goes first`}
                  >
                    {(['whatsapp', 'sms'] as const).map((channel) => (
                      <button
                        key={channel}
                        type="button"
                        className={styles.chip}
                        aria-pressed={kind.channel === channel}
                        disabled={busy}
                        onClick={() =>
                          kind.channel === channel
                            ? undefined
                            : void save(kind, kind.switched_on, channel)
                        }
                      >
                        {channel === 'whatsapp' ? 'WhatsApp first' : 'SMS only'}
                      </button>
                    ))}
                  </div>
                  {count ? (
                    <p className={styles.counts}>
                      Last 7 days: {count.by_whatsapp} on WhatsApp · {count.by_sms} by SMS ·{' '}
                      {count.not_reached} not reached · 👍 {count.likes} · 👎 {count.dislikes} ·{' '}
                      {count.stops} stopped
                    </p>
                  ) : null}
                  {problem?.key === kind.key ? (
                    <p className={styles.error}>{problem.words}</p>
                  ) : null}
                  <div className={styles.actions}>
                    <button
                      type="button"
                      className={
                        kind.switched_on ? styles.button : `${styles.button} ${styles.primary}`
                      }
                      disabled={busy}
                      onClick={() => setAsking(kind)}
                    >
                      {kind.switched_on ? 'Switch off' : 'Switch on'}
                    </button>
                  </div>
                </>
              ) : null}
            </article>
          )
        })}
      </div>

      {/* ===== 3. Asking first ===== */}
      {asking ? (
        <FloatingWindow
          title={
            asking.switched_on ? `Switch off "${asking.title}"?` : `Switch on "${asking.title}"?`
          }
          why={
            asking.switched_on
              ? 'No more of these messages go out. Messages already sent are not affected.'
              : asking.channel === 'whatsapp'
                ? 'Patients who are due start getting this message within 2 hours, then every morning at about 8 am: on WhatsApp, or by SMS if WhatsApp cannot deliver it. Each message costs the hospital. Switch it on only after Meta has approved its template.'
                : 'Patients who are due start getting this message by SMS within 2 hours, then every morning at about 8 am. Each message costs the hospital.'
          }
          onClose={() => (busy ? undefined : setAsking(null))}
        >
          {problem?.key === asking.key ? <p className={styles.error}>{problem.words}</p> : null}
          <div className={windowStyles.buttons}>
            <button
              type="button"
              className={windowStyles.button}
              disabled={busy}
              onClick={() => setAsking(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className={`${windowStyles.button} ${windowStyles.primary}`}
              disabled={busy}
              onClick={() => void save(asking, !asking.switched_on, asking.channel)}
            >
              {busy ? 'Saving…' : asking.switched_on ? 'Yes, switch off' : 'Yes, switch on'}
            </button>
          </div>
        </FloatingWindow>
      ) : null}
    </section>
  )
}
