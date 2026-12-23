/*
 * The windows of the pregnancy card: how far gone, ended, baby born.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: save without the button in the window being pressed.
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import FloatingWindow from '@/components/confirm/FloatingWindow'
import windowStyles from '@/components/confirm/FloatingWindow.module.css'
import PinWindow from '@/components/confirm/PinWindow'
import {
  dayWords,
  daysBetween,
  dueFromGone,
  dueWords,
  endPregnancy,
  recordBirth,
  saveDueDate,
  type NewBaby,
  type PregnancyNow,
} from '@/lib/record/births'
import { VitalPick } from '../Observations'
import styles from '../record.module.css'
import lineStyles from '../lines.module.css'
import chartStyles from '../chart.module.css'
import consultStyles from '../consultation/consultation.module.css'
import buttons from '../../../_parts/patients.module.css'
import {
  type Props,
  today,
  MONTHS,
  NumberButtons,
  WEEKS,
  DAYS,
  timeNow,
  sexWords,
  BIRTH_WEIGHT,
} from './fields'

// 2a. How far gone: months, then weeks and days if she knows them. The due
// date shows at once, as the nurse picks.
export function HowFarGone({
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
      <div className={lineStyles.fields}>
        <div className={`${lineStyles.field} ${lineStyles.fieldWide}`}>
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
// With the person's PIN (request 334).
export function EndedWindow({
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
  return (
    <PinWindow
      title="Pregnancy ended another way?"
      why="The countdown stops and she leaves the Due for birth list. Nothing else is recorded."
      action="Yes, it ended"
      danger={false}
      run={(pin) => endPregnancy(client, pregnancyId, pin)}
      onDone={() => void onDone()}
      onCancel={onClose}
    />
  )
}

// ===== 3. Baby born =====
const NO_BABY: NewBaby = { sex: '', weight: '' }

export function BabyBornWindow({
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
      <div className={lineStyles.fields}>
        <div className={`${lineStyles.field} ${lineStyles.fieldWide}`}>
          <span className={consultStyles.pickLabel}>Day of birth</span>
          <div className={chartStyles.phrases} role="group" aria-label="Day of birth">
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
                className={chartStyles.phrase}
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
              className={lineStyles.input}
              type="date"
              min={earliest}
              max={now}
              value={otherDay}
              onChange={(event) => setOtherDay(event.target.value)}
            />
          ) : null}
        </div>
        <div className={`${lineStyles.field} ${lineStyles.fieldWide}`}>
          <label htmlFor="born-time">Time of birth</label>
          <input
            id="born-time"
            className={lineStyles.input}
            type="time"
            value={time}
            onChange={(event) => setTime(event.target.value)}
          />
        </div>

        {babies.map((baby, index) => (
          <div
            key={index}
            className={`${lineStyles.field} ${lineStyles.fieldWide} ${lineStyles.medicineLine}`}
          >
            <b>{babies.length > 1 ? `Baby ${index + 1}` : 'The baby'}</b>
            <div
              className={chartStyles.phrases}
              role="group"
              aria-label={`Baby ${index + 1}, girl or boy`}
            >
              {(['female', 'male'] as const).map((sex) => (
                <button
                  key={sex}
                  type="button"
                  className={chartStyles.phrase}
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
