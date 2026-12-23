/*
 * A child's vaccines: what is due, giving one, and removing one.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: remove a vaccine without a reason.
 */
'use client'

import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import FloatingWindow from '@/components/confirm/FloatingWindow'
import windowStyles from '@/components/confirm/FloatingWindow.module.css'
import { onChange } from '@/lib/live/changes'
import {
  dayWords,
  daysBetween,
  loadVaccines,
  nextVisit,
  saveVaccines,
  voidVaccines,
  type VaccineVisit,
} from '@/lib/record/births'
import Section from '../Section'
import styles from '../record.module.css'
import lineStyles from '../lines.module.css'
import chartStyles from '../chart.module.css'
import consultStyles from '../consultation/consultation.module.css'
import buttons from '../../../_parts/patients.module.css'
import { type Props, today } from './fields'

// ===== 4. The baby's vaccines =====
export function VaccinesSection({ client, patientId }: Props) {
  const [visits, setVisits] = useState<VaccineVisit[] | null>(null)
  const [giving, setGiving] = useState<string | null>(null)
  const [removing, setRemoving] = useState<VaccineVisit | null>(null)

  const load = useCallback(async () => {
    setVisits(await loadVaccines(client, patientId))
  }, [client, patientId])
  useEffect(() => {
    const first = window.setTimeout(() => void load(), 0)
    const stop = onChange(client, 'records', () => void load())
    return () => {
      window.clearTimeout(first)
      stop()
    }
  }, [client, load])

  if (!visits) return null
  const now = today()
  const next = nextVisit(visits, now)
  const given = visits.filter((visit) => visit.vaccination_id).length

  return (
    <Section title="Vaccines" count={given} open={next !== null && next.state !== 'later'}>
      {/* The reminder, like the vital signs: the next visit and how it stands. */}
      {next ? (
        <div
          className={`${styles.banner} ${
            next.state === 'late'
              ? styles.bannerRed
              : next.state === 'due'
                ? styles.bannerAmber
                : styles.bannerGreen
          }`}
          role="status"
        >
          {next.state === 'later'
            ? `Next: ${next.visit.title}, ${dayWords(next.visit.due_on)}.`
            : next.state === 'due'
              ? `Due now: ${next.visit.title} (from ${dayWords(next.visit.due_on)}).`
              : `Missed: ${next.visit.title} was due ${dayWords(next.visit.due_on)}.`}
        </div>
      ) : (
        <div className={`${styles.banner} ${styles.bannerGreen}`} role="status">
          Every visit on the list is recorded.
        </div>
      )}

      {visits.map((visit) => {
        const left = daysBetween(now, visit.due_on)
        return (
          <div key={visit.visit_key} className={lineStyles.line}>
            <div className={lineStyles.lineTop}>
              <b>{visit.title}</b>
              <span className={styles.muted}>{dayWords(visit.due_on)}</span>
            </div>
            {visit.vaccination_id ? (
              <>
                <span>
                  Given {visit.given_on ? dayWords(visit.given_on) : ''}: {visit.given?.join(', ')}
                </span>
                <div className={buttons.buttons}>
                  <button
                    type="button"
                    className={buttons.button}
                    onClick={() => setRemoving(visit)}
                  >
                    Recorded by mistake
                  </button>
                </div>
              </>
            ) : giving === visit.visit_key ? (
              <GiveForm
                client={client}
                patientId={patientId}
                visit={visit}
                onCancel={() => setGiving(null)}
                onDone={async () => {
                  setGiving(null)
                  await load()
                }}
              />
            ) : (
              <>
                <span className={styles.muted}>{visit.vaccines.join(', ')}</span>
                {left <= 14 ? (
                  <button
                    type="button"
                    className={`${buttons.button} ${buttons.primary}`}
                    onClick={() => setGiving(visit.visit_key)}
                  >
                    Record vaccines given
                  </button>
                ) : null}
              </>
            )}
          </div>
        )
      })}

      {removing && removing.vaccination_id ? (
        <RemoveWindow
          client={client}
          vaccinationId={removing.vaccination_id}
          title={removing.title}
          onClose={() => setRemoving(null)}
          onDone={async () => {
            setRemoving(null)
            await load()
          }}
        />
      ) : null}
    </Section>
  )
}

// 4a. Tick the vaccines of one visit; Other types one not on the list,
// and it joins the list for everybody.
function GiveForm({
  client,
  patientId,
  visit,
  onCancel,
  onDone,
}: Props & {
  visit: VaccineVisit
  onCancel: () => void
  onDone: () => void | Promise<void>
}) {
  const [ticked, setTicked] = useState<string[]>(visit.vaccines)
  const [other, setOther] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const toggle = (name: string) =>
    setTicked((list) => (list.includes(name) ? list.filter((x) => x !== name) : [...list, name]))
  const typed = other?.trim().replace(/\s+/g, ' ') ?? ''
  const given = typed ? [...ticked, typed] : ticked

  async function save() {
    setBusy(true)
    setProblem(null)
    const answer = await saveVaccines(client, patientId, visit.visit_key, given, today())
    setBusy(false)
    if (answer) setProblem(answer)
    else await onDone()
  }

  return (
    <div className={styles.form}>
      <span className={consultStyles.pickLabel}>Tick what was given today</span>
      <div
        className={chartStyles.phrases}
        role="group"
        aria-label={`${visit.title}, vaccines given`}
      >
        {visit.vaccines.map((name) => (
          <button
            key={name}
            type="button"
            className={chartStyles.phrase}
            aria-pressed={ticked.includes(name)}
            onClick={() => toggle(name)}
          >
            {name}
          </button>
        ))}
        <button
          type="button"
          className={chartStyles.phrase}
          aria-pressed={other !== null}
          onClick={() => setOther(other === null ? '' : null)}
        >
          Other
        </button>
      </div>
      {other !== null ? (
        <input
          aria-label="Another vaccine given"
          className={lineStyles.input}
          autoFocus
          maxLength={60}
          placeholder="Type the vaccine. It joins this list for everybody."
          value={other}
          onChange={(event) => setOther(event.target.value)}
        />
      ) : null}
      {problem ? <p className={styles.error}>{problem}</p> : null}
      <div className={buttons.buttons}>
        <button type="button" className={buttons.button} disabled={busy} onClick={onCancel}>
          Cancel
        </button>
        <button
          type="button"
          className={`${buttons.button} ${buttons.primary}`}
          disabled={busy || given.length === 0}
          onClick={() => void save()}
        >
          {busy ? 'Saving…' : 'Save vaccines'}
        </button>
      </div>
    </div>
  )
}

// 4b. Recorded by mistake: removed with a reason, and kept in the log.
const REMOVE_REASONS = ['Wrong baby', 'Wrong visit', 'Not given after all']

function RemoveWindow({
  client,
  vaccinationId,
  title,
  onClose,
  onDone,
}: {
  client: SupabaseClient
  vaccinationId: number
  title: string
  onClose: () => void
  onDone: () => void | Promise<void>
}) {
  const [reason, setReason] = useState('')
  const [typing, setTyping] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  return (
    <FloatingWindow
      title={`Remove ${title}?`}
      why="The visit shows as not given again. What was recorded stays in the log, with the reason."
      onClose={() => (busy ? undefined : onClose())}
    >
      <div className={windowStyles.choices} role="group" aria-label="Why">
        {REMOVE_REASONS.map((words) => (
          <button
            key={words}
            type="button"
            className={!typing && reason === words ? windowStyles.choiceOn : windowStyles.choice}
            aria-pressed={!typing && reason === words}
            onClick={() => {
              setTyping(false)
              setReason(words)
            }}
          >
            {words}
          </button>
        ))}
        <button
          type="button"
          className={typing ? windowStyles.choiceOn : windowStyles.choice}
          aria-pressed={typing}
          onClick={() => {
            setTyping(true)
            setReason('')
          }}
        >
          Other
        </button>
      </div>
      {typing ? (
        <input
          aria-label="Why, in a few words"
          className={windowStyles.input}
          autoFocus
          maxLength={200}
          placeholder="Why, in a few words"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      ) : null}
      {problem ? <p className={windowStyles.problem}>{problem}</p> : null}
      <div className={windowStyles.buttons}>
        <button type="button" className={windowStyles.button} disabled={busy} onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className={`${windowStyles.button} ${windowStyles.danger}`}
          disabled={busy || !reason.trim()}
          onClick={async () => {
            setBusy(true)
            setProblem(null)
            const answer = await voidVaccines(client, vaccinationId, reason.trim())
            setBusy(false)
            if (answer) setProblem(answer)
            else await onDone()
          }}
        >
          {busy ? 'Removing…' : 'Remove'}
        </button>
      </div>
    </FloatingWindow>
  )
}
