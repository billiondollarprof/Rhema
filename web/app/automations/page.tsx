/*
 * app/automations/page.tsx: Automations, the messages and alerts that send
 * themselves.
 *
 * Why: request 150 (Anthony, 2026-11-04), for showing the system to a new
 * client: "at the back of the hamburger menu, put automations there...
 * the WhatsApp messaging stuff that we are going to automate, the birthday,
 * happy birthday... put them as coming soon." Then request 317
 * (2026-12-14): the 4 messages to patients are real (reminders, birthday,
 * the 3 day check-in), with the Messages place where the admin reads what
 * patients send and answers. The rest stay "coming soon".
 *
 * Who sees what: everybody sees the messages and whether each is On. The
 * admin switches them, sees the last 7 days, and reads the Messages place.
 * On the testing site only, the admin can send waiting messages now
 * (request 337), because testing has no timer.
 *
 * Never: send anything from the "coming soon" cards; show patients'
 * messages to anybody but the admin (the database refuses anyway).
 */
'use client'

import { useCallback, useEffect, useState } from 'react'
import styles from './automations.module.css'
import AppShell from '@/components/shell/AppShell'
import Conversations from './_parts/Conversations'
import MessageKinds from './_parts/MessageKinds'
import SendNow from './_parts/SendNow'
import {
  COUNTS_KEY,
  KINDS_KEY,
  loadCounts,
  loadKinds,
  type Counts,
  type Kind,
} from '@/lib/automations/automations'
import Icon from '@/components/shell/Icon'
import { useRemembered } from '@/lib/cache/useRemembered'
import { useRightPage } from '@/lib/auth/routes'
import { useAuth } from '@/lib/auth/session'
import { IMMUNISATION_MESSAGES, useFeature } from '@/lib/features/features'

// ===== 1. Coming soon: what will send itself later =====
// Lab results ready and the baby's vaccine reminders are built (requests
// 319 to 325), so they are real messages above, not here (request 338).
type Automation = { icon: string; title: string; when: string; does: string; by: string[] }

const FOR_PATIENTS: Automation[] = [
  {
    icon: 'pill',
    title: 'Medicine refill reminders',
    when: 'A few days before a prescription runs out',
    does: 'Reminds the patient to come back for a refill.',
    by: ['WhatsApp'],
  },
  {
    icon: 'file',
    title: 'Receipts on WhatsApp',
    when: 'As soon as a payment is saved',
    does: 'Sends the patient their receipt.',
    by: ['WhatsApp', 'Email'],
  },
]

const FOR_THE_HOSPITAL: Automation[] = [
  {
    icon: 'chart',
    title: 'Daily summary',
    when: 'Every evening at 7 pm',
    does: 'Sends the Medical Director the patients seen, the payments and the results still waiting.',
    by: ['WhatsApp', 'Email'],
  },
  {
    icon: 'clock',
    title: 'Long waits',
    when: 'When a patient has waited more than an hour',
    does: 'Alerts the Matron, so nobody is forgotten in a queue.',
    by: ['In the app'],
  },
  {
    icon: 'bell',
    title: 'Low drug stock',
    when: 'When a drug is running low',
    does: 'Alerts the Pharmacy before it runs out.',
    by: ['In the app', 'WhatsApp'],
  },
]

export default function AutomationsPage() {
  const auth = useAuth()
  useRightPage(auth.status, '/automations/')
  const { client, staff: me } = auth
  const isAdmin = Boolean(me?.can_admin)
  // Request 354: the two vaccine messages show only while Immunisation is on.
  const immunisation = useFeature(client, 'immunisation')

  // ===== 2. The messages to patients, and their last 7 days =====
  const [kinds, setKinds] = useRemembered<Kind[] | null>(me?.id, KINDS_KEY, null)
  const [counts, setCounts] = useRemembered<Counts[] | null>(me?.id, COUNTS_KEY, null)
  const reload = useCallback(async () => {
    if (!client) return
    const [found, numbers] = await Promise.all([
      loadKinds(client),
      isAdmin ? loadCounts(client) : null,
    ])
    if (found) setKinds(found)
    if (numbers) setCounts(numbers)
  }, [client, isAdmin, setKinds, setCounts])

  useEffect(() => {
    if (auth.status !== 'ready') return
    const timer = window.setTimeout(() => void reload(), 0)
    return () => window.clearTimeout(timer)
  }, [auth.status, reload])

  if (auth.status !== 'ready' || !client) return null

  return (
    <AppShell>
      <div className={styles.page}>
        <div className={styles.head}>
          <span className={styles.headIcon}>
            <Icon name="bolt" size={22} />
          </span>
          <div>
            <h2>Automations</h2>
            <p className={styles.muted}>
              Messages and alerts that send themselves, so nobody has to remember.
            </p>
          </div>
        </div>
        {kinds ? (
          <MessageKinds
            client={client}
            kinds={kinds.filter(
              (kind) => immunisation.on === true || !IMMUNISATION_MESSAGES.includes(kind.key),
            )}
            counts={counts}
            isAdmin={isAdmin}
            onChanged={() => void reload()}
          />
        ) : null}
        {isAdmin ? <SendNow client={client} onSent={() => void reload()} /> : null}
        {isAdmin ? <Conversations client={client} /> : null}
        <Group title="Coming soon, for patients" list={FOR_PATIENTS} />
        <Group title="Coming soon, for the hospital" list={FOR_THE_HOSPITAL} />
      </div>
    </AppShell>
  )
}

// ===== 3. One group of automations =====
function Group({ title, list }: { title: string; list: Automation[] }) {
  return (
    <section className={styles.group} aria-label={title}>
      <h3>{title}</h3>
      <div className={styles.grid}>
        {list.map((automation) => (
          <article key={automation.title} className={styles.card}>
            <div className={styles.cardTop}>
              <span className={styles.icon}>
                <Icon name={automation.icon} size={20} />
              </span>
              <b>{automation.title}</b>
              <span className={styles.soon}>Coming soon</span>
            </div>
            <dl className={styles.rule}>
              <div>
                <dt>When</dt>
                <dd>{automation.when}</dd>
              </div>
              <div>
                <dt>Then</dt>
                <dd>{automation.does}</dd>
              </div>
            </dl>
            <div className={styles.channels}>
              {automation.by.map((channel) => (
                <span key={channel} className={styles.channel}>
                  {channel}
                </span>
              ))}
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
