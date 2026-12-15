/*
 * record/_parts/Births.tsx: the mother's due date and Baby born, and the
 * baby's vaccines, inside the medical record (requests 323, 324 and 325,
 * 2026-12-15).
 *
 * Why: Anthony's design. The nurse picks how far gone the mother is
 * (months, then weeks and days if she knows them) and the app shows at
 * once the days left and the probable birth date. From 30 days before the
 * due date the card shows Baby born. Baby born is for a baby born alive
 * only and makes each baby's file. Anything else is "Pregnancy ended
 * another way", with no reason and no record of the child. The baby's
 * record shows the vaccine visits, which is due and which was given.
 *
 * Sections in this file:
 *   1. Small helpers.
 *   2. PregnancyCard: the countdown, How far gone, Baby born.
 *   3. BabyBornWindow: the day, the time, and each baby.
 *   4. VaccinesSection: the baby's visits, tick what was given.
 *
 * Never: record a birth that was not a live birth, or show the due date
 * worked out differently from the database (lib/record/births.ts).
 */
'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import FloatingWindow from '@/components/confirm/FloatingWindow'
import windowStyles from '@/components/confirm/FloatingWindow.module.css'
import { serverNow } from '@/lib/time/serverTime'
import { HOSPITAL_TIME_ZONE, hospitalDay } from '@/lib/time/zone'
import { onChange } from '@/lib/live/changes'
import {
  NEAR_DAYS,
  dayWords,
  daysBetween,
  dueFromGone,
  dueWords,
  endPregnancy,
  loadPregnancy,
  loadVaccines,
  nextVisit,
  recordBirth,
  saveDueDate,
  saveVaccines,
  voidVaccines,
  type NewBaby,
  type PregnancyNow,
  type VaccineVisit,
} from '@/lib/record/births'
import Section from './Section'
import { VitalPick, type Range } from './Observations'
import styles from './record.module.css'
import buttons from '../../_parts/patients.module.css'

type Props = { client: SupabaseClient; patientId: number }

// ===== 1. Small helpers =====
const today = () => hospitalDay(serverNow())
// The time now at the hospital, as HH:MM, for the time of birth.
const timeNow = () =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: HOSPITAL_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(serverNow())

const MONTHS: Range = { from: 0, to: 9, step: 1, start: '6', decimals: 0 }
const WEEKS = [0, 1, 2, 3, 4]
const DAYS = [0, 1, 2, 3, 4, 5, 6]
// A newborn's weight, picked from 0.5 to 6 kg, opening at 3.2.
const BIRTH_WEIGHT: Range = { from: 0.5, to: 6, step: 0.1, start: '3.2', decimals: 1 }

const sexWords = (sex: 'female' | 'male') => (sex === 'female' ? 'Girl' : 'Boy')

// Number buttons, one chosen (CLAUDE.md "Pick, never type": 8 or fewer).
function NumberButtons({
  label,
  values,
  value,
  onChange,
}: {
  label: string
  values: number[]
  value: number
  onChange: (value: number) => void
}) {
  return (
    <div className={`${styles.field} ${styles.fieldWide}`}>
      <span className={styles.pickLabel}>{label}</span>
      <div className={styles.phrases} role="group" aria-label={label}>
        {values.map((number) => (
          <button
            key={number}
            type="button"
            className={styles.phrase}
            aria-pressed={value === number}
            onClick={() => onChange(number)}
          >
            {number}
          </button>
        ))}
      </div>
    </div>
  )
}

// ===== 2. The mother's card =====
export function PregnancyCard({ client, patientId }: Props) {
  const [pregnancy, setPregnancy] = useState<PregnancyNow | null | undefined>(undefined)
  const [changing, setChanging] = useState(false)
  const [asking, setAsking] = useState<'born' | 'ended' | null>(null)

  const load = useCallback(async () => {
    setPregnancy(await loadPregnancy(client, patientId))
  }, [client, patientId])
  useEffect(() => {
    const first = window.setTimeout(() => void load(), 0)
    const stop = onChange(client, 'records', () => void load())
    return () => {
      window.clearTimeout(first)
      stop()
    }
  }, [client, load])

  // Not read yet: nothing, rather than a guess.
  if (pregnancy === undefined) return null

  const expecting = pregnancy?.state === 'expecting' ? pregnancy : null
  const left = expecting ? daysBetween(today(), expecting.due_on) : null
  const near = left !== null && left <= NEAR_DAYS

  return (
    <section className={styles.planBanner} aria-label="Pregnancy">
      <span>Pregnancy</span>

      {/* The countdown, and Baby born from 30 days before. */}
      {expecting && left !== null ? (
        <>
          <b className={left < 0 ? styles.overdue : undefined}>
            {dueWords(left)} · probable birth date {dayWords(expecting.due_on)}
          </b>
          <small>
            Picked as {expecting.gone_months} months
            {expecting.gone_weeks ? `, ${expecting.gone_weeks} weeks` : ''}
            {expecting.gone_days ? `, ${expecting.gone_days} days` : ''} gone.
            {left < 0 ? ' Record the birth when the baby is born.' : ''}
          </small>
          <div className={buttons.buttons}>
            {near ? (
              <button
                type="button"
                className={`${buttons.button} ${buttons.primary}`}
                onClick={() => setAsking('born')}
              >
                Baby born
              </button>
            ) : null}
            <button type="button" className={buttons.button} onClick={() => setChanging(true)}>
              Change how far gone
            </button>
            <button type="button" className={buttons.button} onClick={() => setAsking('ended')}>
              Pregnancy ended another way
            </button>
          </div>
        </>
      ) : null}

      {/* The last pregnancy, when it is over. */}
      {pregnancy && pregnancy.state === 'delivered' ? (
        <>
          <b>Baby born {pregnancy.ended_on ? dayWords(pregnancy.ended_on) : ''}</b>
          {pregnancy.babies.map((baby) => (
            <div key={baby.baby_id} className={styles.babyRow}>
              <small>
                {sexWords(baby.sex)}
                {baby.weight_kg !== null ? `, ${baby.weight_kg} kg` : ''}
                {baby.born_time ? `, born ${baby.born_time.slice(0, 5)}` : ''}
              </small>
              <Link className={buttons.button} href={`/patients/record/?p=${baby.baby_id}`}>
                Open record
              </Link>
            </div>
          ))}
        </>
      ) : null}
      {pregnancy && pregnancy.state === 'ended' ? (
        <b>Pregnancy ended {pregnancy.ended_on ? dayWords(pregnancy.ended_on) : ''}.</b>
      ) : null}

      {/* How far gone: asked when there is no pregnancy now. */}
      {!expecting && !changing ? (
        pregnancy ? (
          <div className={buttons.buttons}>
            <button type="button" className={buttons.button} onClick={() => setChanging(true)}>
              New pregnancy
            </button>
          </div>
        ) : (
          <HowFarGone client={client} patientId={patientId} onDone={load} />
        )
      ) : null}
      {changing ? (
        <HowFarGone
          client={client}
          patientId={patientId}
          start={expecting ?? undefined}
          onDone={async () => {
            setChanging(false)
            await load()
          }}
          onCancel={() => setChanging(false)}
        />
      ) : null}

      {asking === 'born' && expecting ? (
        <BabyBornWindow
          client={client}
          pregnancyId={expecting.id}
          onClose={() => setAsking(null)}
          onDone={async () => {
            setAsking(null)
            await load()
          }}
        />
      ) : null}
      {asking === 'ended' && expecting ? (
        <EndedWindow
          client={client}
          pregnancyId={expecting.id}
          onClose={() => setAsking(null)}
          onDone={async () => {
            setAsking(null)
            await load()
          }}
        />
      ) : null}
    </section>
  )
}

// 2a. How far gone: months, then weeks and days if she knows them. The due
// date shows at once, as the nurse picks.
function HowFarGone({
  client,
  patientId,
  start,
  onDone,
  onCancel,
}: Props & {
  start?: PregnancyNow
  onDone: () => void | Promise<void>
  onCancel?: () => void
}) {
  const [months, setMonths] = useState(start ? String(start.gone_months) : '')
  const [weeks, setWeeks] = useState(start?.gone_weeks ?? 0)
  const [days, setDays] = useState(start?.gone_days ?? 0)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const monthNumber = /^\d$/.test(months.trim()) ? Number(months) : null
  const due = monthNumber === null ? null : dueFromGone(today(), monthNumber, weeks, days)
  const left = due ? daysBetween(today(), due) : null

  async function save() {
    if (monthNumber === null || !due) return
    setBusy(true)
    setProblem(null)
    const answer = await saveDueDate(client, patientId, monthNumber, weeks, days)
    setBusy(false)
    if (answer) {
      setProblem(answer)
      return
    }
    await onDone()
  }

  return (
    <div className={styles.form}>
      <b>How far gone is she?</b>
      <div className={styles.fields}>
        <div className={`${styles.field} ${styles.fieldWide}`}>
          <label htmlFor={`gone-months-${patientId}`}>Months</label>
          <VitalPick
            id={`gone-months-${patientId}`}
            range={MONTHS}
            value={months}
            onChange={setMonths}
            invalid={months.trim() !== '' && monthNumber === null}
          />
        </div>
        <NumberButtons
          label="Weeks, if she knows"
          values={WEEKS}
          value={weeks}
          onChange={setWeeks}
        />
        <NumberButtons label="Days, if she knows" values={DAYS} value={days} onChange={setDays} />
      </div>
      {due && left !== null ? (
        <p role="status">
          <b>{dueWords(left)}</b> · probable birth date <b>{dayWords(due)}</b>
        </p>
      ) : monthNumber !== null ? (
        <p className={styles.error}>Check how far gone: from 1 week to about 9 months.</p>
      ) : (
        <p className={styles.muted}>Pick the months, and the due date shows here.</p>
      )}
      {problem ? <p className={styles.error}>{problem}</p> : null}
      <div className={buttons.buttons}>
        {onCancel ? (
          <button type="button" className={buttons.button} disabled={busy} onClick={onCancel}>
            Cancel
          </button>
        ) : null}
        <button
          type="button"
          className={`${buttons.button} ${buttons.primary}`}
          disabled={busy || !due}
          onClick={() => void save()}
        >
          {busy ? 'Saving…' : 'Save due date'}
        </button>
      </div>
    </div>
  )
}

// 2b. Pregnancy ended another way: no reason, no record of the child.
function EndedWindow({
  client,
  pregnancyId,
  onClose,
  onDone,
}: {
  client: SupabaseClient
  pregnancyId: number
  onClose: () => void
  onDone: () => void | Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  return (
    <FloatingWindow
      title="Pregnancy ended another way?"
      why="The countdown stops and she leaves the Due for birth list. Nothing else is recorded."
      onClose={() => (busy ? undefined : onClose())}
    >
      {problem ? <p className={windowStyles.problem}>{problem}</p> : null}
      <div className={windowStyles.buttons}>
        <button type="button" className={windowStyles.button} disabled={busy} onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className={`${windowStyles.button} ${windowStyles.primary}`}
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            setProblem(null)
            const answer = await endPregnancy(client, pregnancyId)
            setBusy(false)
            if (answer) setProblem(answer)
            else await onDone()
          }}
        >
          {busy ? 'Saving…' : 'Yes, it ended'}
        </button>
      </div>
    </FloatingWindow>
  )
}

// ===== 3. Baby born =====
const NO_BABY: NewBaby = { sex: '', weight: '' }

function BabyBornWindow({
  client,
  pregnancyId,
  onClose,
  onDone,
}: {
  client: SupabaseClient
  pregnancyId: number
  onClose: () => void
  onDone: () => void | Promise<void>
}) {
  const [day, setDay] = useState<'today' | 'yesterday' | 'other'>('today')
  const [otherDay, setOtherDay] = useState('')
  const [time, setTime] = useState(timeNow)
  const [babies, setBabies] = useState<NewBaby[]>([{ ...NO_BABY }])
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const now = today()
  const yesterday = new Date(new Date(`${now}T00:00:00Z`).getTime() - 86400000)
    .toISOString()
    .slice(0, 10)
  const earliest = new Date(new Date(`${now}T00:00:00Z`).getTime() - 90 * 86400000)
    .toISOString()
    .slice(0, 10)
  const bornOn = day === 'today' ? now : day === 'yesterday' ? yesterday : otherDay
  const weightBad = (typed: string) => {
    if (!typed.trim()) return false
    const kg = Number(typed)
    return !Number.isFinite(kg) || kg < 0.3 || kg > 7
  }
  const ready = Boolean(bornOn) && babies.every((baby) => baby.sex && !weightBad(baby.weight))

  const change = (index: number, value: Partial<NewBaby>) =>
    setBabies((list) => list.map((baby, at) => (at === index ? { ...baby, ...value } : baby)))

  async function save() {
    setBusy(true)
    setProblem(null)
    const answer = await recordBirth(client, pregnancyId, bornOn, time, babies)
    setBusy(false)
    if (typeof answer === 'string') {
      setProblem(answer)
      return
    }
    await onDone()
  }

  return (
    <FloatingWindow
      title="Baby born"
      why="Only for a baby born alive. Each baby gets a file, with the mother's phone and address."
      onClose={() => (busy ? undefined : onClose())}
    >
      <div className={styles.fields}>
        <div className={`${styles.field} ${styles.fieldWide}`}>
          <span className={styles.pickLabel}>Day of birth</span>
          <div className={styles.phrases} role="group" aria-label="Day of birth">
            {(
              [
                ['today', 'Today'],
                ['yesterday', 'Yesterday'],
                ['other', 'Another day'],
              ] as const
            ).map(([key, words]) => (
              <button
                key={key}
                type="button"
                className={styles.phrase}
                aria-pressed={day === key}
                onClick={() => setDay(key)}
              >
                {words}
              </button>
            ))}
          </div>
          {day === 'other' ? (
            <input
              aria-label="The day of birth"
              className={styles.input}
              type="date"
              min={earliest}
              max={now}
              value={otherDay}
              onChange={(event) => setOtherDay(event.target.value)}
            />
          ) : null}
        </div>
        <div className={`${styles.field} ${styles.fieldWide}`}>
          <label htmlFor="born-time">Time of birth</label>
          <input
            id="born-time"
            className={styles.input}
            type="time"
            value={time}
            onChange={(event) => setTime(event.target.value)}
          />
        </div>

        {babies.map((baby, index) => (
          <div key={index} className={`${styles.field} ${styles.fieldWide} ${styles.medicineLine}`}>
            <b>{babies.length > 1 ? `Baby ${index + 1}` : 'The baby'}</b>
            <div
              className={styles.phrases}
              role="group"
              aria-label={`Baby ${index + 1}, girl or boy`}
            >
              {(['female', 'male'] as const).map((sex) => (
                <button
                  key={sex}
                  type="button"
                  className={styles.phrase}
                  aria-pressed={baby.sex === sex}
                  onClick={() => change(index, { sex })}
                >
                  {sexWords(sex)}
                </button>
              ))}
            </div>
            <label htmlFor={`born-weight-${index}`}>Weight (kg)</label>
            <VitalPick
              id={`born-weight-${index}`}
              range={BIRTH_WEIGHT}
              value={baby.weight}
              onChange={(weight) => change(index, { weight })}
              invalid={weightBad(baby.weight)}
            />
            {babies.length > 1 ? (
              <button
                type="button"
                className={buttons.button}
                onClick={() => setBabies((list) => list.filter((_, at) => at !== index))}
              >
                Remove this baby
              </button>
            ) : null}
          </div>
        ))}
      </div>
      {babies.length < 4 ? (
        <button
          type="button"
          className={buttons.button}
          onClick={() => setBabies((list) => [...list, { ...NO_BABY }])}
        >
          + Add another baby (twins)
        </button>
      ) : null}
      {problem ? <p className={windowStyles.problem}>{problem}</p> : null}
      <div className={windowStyles.buttons}>
        <button type="button" className={windowStyles.button} disabled={busy} onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className={`${windowStyles.button} ${windowStyles.primary}`}
          disabled={busy || !ready}
          onClick={() => void save()}
        >
          {busy ? 'Saving…' : 'Record the birth'}
        </button>
      </div>
    </FloatingWindow>
  )
}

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
          <div key={visit.visit_key} className={styles.line}>
            <div className={styles.lineTop}>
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
      <span className={styles.pickLabel}>Tick what was given today</span>
      <div className={styles.phrases} role="group" aria-label={`${visit.title}, vaccines given`}>
        {visit.vaccines.map((name) => (
          <button
            key={name}
            type="button"
            className={styles.phrase}
            aria-pressed={ticked.includes(name)}
            onClick={() => toggle(name)}
          >
            {name}
          </button>
        ))}
        <button
          type="button"
          className={styles.phrase}
          aria-pressed={other !== null}
          onClick={() => setOther(other === null ? '' : null)}
        >
          Other
        </button>
      </div>
      {other !== null ? (
        <input
          aria-label="Another vaccine given"
          className={styles.input}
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
