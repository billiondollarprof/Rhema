/*
 * admin/_parts/VaccinesTab.tsx: the vaccine list for each visit, changed by
 * the admin (request 324, 2026-12-15).
 *
 * Why: Anthony: "the vaccine list can be changed in the app... as an
 * admin." The list starts with the national schedule (at birth, 6, 10 and
 * 14 weeks, 6, 9 and 15 months). The nurses tick from it on the baby's
 * record; a vaccine a nurse types with Other joins the list by itself.
 *
 * Never: change when a visit is due here. Only the vaccines in it.
 */
'use client'

import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { loadVisitLists, saveVisitList, type VisitList } from '@/lib/record/births'
import styles from './admin.module.css'

// ===== 1. The tab =====
export default function VaccinesTab({ client }: { client: SupabaseClient }) {
  const [visits, setVisits] = useState<VisitList[] | null>(null)

  const load = useCallback(async () => {
    setVisits(await loadVisitLists(client))
  }, [client])
  useEffect(() => {
    const first = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(first)
  }, [load])

  if (!visits) return <p className={styles.muted}>Loading…</p>
  return (
    <div className={styles.list}>
      <p className={styles.muted}>
        The vaccines for each visit. The nurses tick from these on the baby&apos;s record.
      </p>
      {visits.map((visit) => (
        <VisitCard
          key={`${visit.key}-${visit.vaccines.join('|')}`}
          client={client}
          visit={visit}
          onDone={load}
        />
      ))}
    </div>
  )
}

// ===== 2. One visit =====
function VisitCard({
  client,
  visit,
  onDone,
}: {
  client: SupabaseClient
  visit: VisitList
  onDone: () => void | Promise<void>
}) {
  const [list, setList] = useState<string[]>(visit.vaccines)
  const [adding, setAdding] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const changed = list.join('|') !== visit.vaccines.join('|')
  const typed = adding.trim().replace(/\s+/g, ' ')

  async function save() {
    setBusy(true)
    setProblem(null)
    const answer = await saveVisitList(client, visit.key, list)
    setBusy(false)
    if (answer) setProblem(answer)
    else await onDone()
  }

  return (
    <div className={styles.card}>
      <h3>{visit.title}</h3>
      <div className={styles.buttons} role="group" aria-label={`${visit.title}, vaccines`}>
        {list.map((name) => (
          <button
            key={name}
            type="button"
            className={`${styles.button} ${styles.small}`}
            aria-label={`Take ${name} off the list`}
            disabled={list.length === 1}
            onClick={() => setList(list.filter((x) => x !== name))}
          >
            {name} ✕
          </button>
        ))}
      </div>
      {list.length < 12 ? (
        <div className={styles.buttons}>
          <input
            aria-label={`Add a vaccine to ${visit.title}`}
            className={styles.input}
            maxLength={60}
            placeholder="Add a vaccine"
            value={adding}
            onChange={(event) => setAdding(event.target.value)}
          />
          <button
            type="button"
            className={styles.button}
            disabled={!typed || list.includes(typed)}
            onClick={() => {
              setList([...list, typed])
              setAdding('')
            }}
          >
            Add
          </button>
        </div>
      ) : null}
      {problem ? <p className={styles.error}>{problem}</p> : null}
      {changed ? (
        <div className={styles.buttons}>
          <button
            type="button"
            className={styles.button}
            disabled={busy}
            onClick={() => setList(visit.vaccines)}
          >
            Cancel
          </button>
          <button
            type="button"
            className={`${styles.button} ${styles.primary}`}
            disabled={busy}
            onClick={() => void save()}
          >
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      ) : null}
    </div>
  )
}
