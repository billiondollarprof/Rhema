/*
 * app/debts/page.tsx: Outstanding balances, from the menu.
 *
 * Why: Anthony, 2026-12-02 (requests 273 and 276): "build the outstanding
 * balance section that lists all the people with an outstanding balance...
 * every single person, whether admitted or not admitted... when they click on
 * the person's name, the system shows the name, the information of the
 * person, what the person bought, what the person is owing, when... when the
 * person pays, their name automatically leaves that section." Old debts (6
 * months untouched) are on their own tab: "hidden from the main list. Still
 * searchable."
 *
 * What is here: Main and Old debts, a search box, the list; a tap opens the
 * debt in full (DebtView): items, payments, Take payment, Write off the debt.
 *
 * Never: work out money here. The database answers, and only to those who see
 * bills.
 */
'use client'

import { useCallback, useEffect, useState } from 'react'
import AppShell from '@/components/shell/AppShell'
import styles from './debts.module.css'
import DebtView from './_parts/DebtView'
import { useAuth } from '@/lib/auth/session'
import { useRemembered } from '@/lib/cache/useRemembered'
import { useRightPage } from '@/lib/auth/routes'
import { DEBTS_KEY, canSeeDebts, loadDebts, STATE_WORDS, type DebtRow } from '@/lib/debts/debts'
import { naira } from '@/lib/history/history'
import { HOSPITAL_TIME_ZONE } from '@/lib/time/zone'

const day = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', {
    timeZone: HOSPITAL_TIME_ZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

export default function DebtsPage() {
  const { client, staff, status } = useAuth()
  // Not signed in, or locked: off to the sign in or lock page, like every
  // other screen, instead of an empty page (request 285).
  useRightPage(status, '/debts/')
  const [old, setOld] = useState(false)
  const [search, setSearch] = useState('')
  // The list as last loaded shows at once (request 363). A search is not kept.
  const [kept, setKept] = useRemembered<DebtRow[] | undefined>(staff?.id, DEBTS_KEY, undefined)
  const [found, setFound] = useState<DebtRow[] | null | undefined>(undefined)
  const plain = !old && !search.trim()
  const rows = plain ? (kept ?? found) : found
  const [openId, setOpenId] = useState<number | null>(null)
  const allowed = Boolean(staff && canSeeDebts(staff))

  const load = useCallback(async () => {
    if (!client || !allowed) return
    const list = await loadDebts(client, search, old)
    if (list && !old && !search.trim()) setKept(list)
    setFound(list)
  }, [client, allowed, search, old, setKept])

  // Asked again when the tab or the search changes (a short wait while typing).
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), search ? 250 : 0)
    return () => window.clearTimeout(timer)
  }, [load, search])

  const total = (rows ?? []).reduce((sum, row) => sum + row.owed, 0)

  return (
    <AppShell>
      <div className={styles.page}>
        <h2>Outstanding balances</h2>
        {!allowed ? (
          <p className={styles.muted}>
            This list is for the Front Desk, the doctors, the matron and the admin.
          </p>
        ) : null}

        {allowed && openId === null ? (
          <>
            <div className={styles.tabs} role="tablist" aria-label="Debts">
              <button
                role="tab"
                aria-selected={!old}
                className={!old ? styles.tabOn : styles.tab}
                onClick={() => setOld(false)}
              >
                Owing
              </button>
              <button
                role="tab"
                aria-selected={old}
                className={old ? styles.tabOn : styles.tab}
                onClick={() => setOld(true)}
              >
                Old debts
              </button>
            </div>
            <input
              className={styles.search}
              type="search"
              placeholder="Search by name or patient number"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Search by name or patient number"
            />
            {old ? (
              <p className={styles.muted}>
                Nobody has touched these for 6 months. They are all kept here, and opening one puts
                it back on the main list.
              </p>
            ) : null}
            {rows === undefined ? <p className={styles.muted}>Loading…</p> : null}
            {rows === null ? (
              <p className={styles.muted}>
                The list could not be read. Check the internet and try again.
              </p>
            ) : null}
            {rows && rows.length === 0 ? (
              <p className={styles.muted}>
                {search ? 'Nobody matches.' : old ? 'No old debts.' : 'Nobody owes.'}
              </p>
            ) : null}
            {rows && rows.length > 0 ? (
              <>
                <p className={styles.total}>
                  {rows.length} {rows.length === 1 ? 'person' : 'people'} owing{' '}
                  <b>{naira(total)}</b>
                </p>
                <div className={styles.list}>
                  {rows.map((row) => (
                    <button
                      key={row.patient_id}
                      className={styles.row}
                      onClick={() => setOpenId(row.patient_id)}
                    >
                      <span className={styles.rowText}>
                        <b>{row.full_name}</b>
                        <small>
                          {row.patient_number} · {STATE_WORDS[row.state]} · since {day(row.since)}
                        </small>
                      </span>
                      <span className={styles.owed}>{naira(row.owed)}</span>
                    </button>
                  ))}
                </div>
              </>
            ) : null}
          </>
        ) : null}

        {allowed && openId !== null && client && staff ? (
          <DebtView
            client={client}
            staff={staff}
            patientId={openId}
            onBack={() => {
              setOpenId(null)
              void load()
            }}
          />
        ) : null}
      </div>
    </AppShell>
  )
}
