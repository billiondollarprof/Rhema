/*
 * components/shifts/ShiftWatchCard.tsx: on the Shifts page (Home has one
 * line, ShiftWatchLine), for the admin and the matron: extended shifts (a red, pulsing line each) and the shift patterns
 * the system has learned (request 311).
 *
 * Why: Anthony, 2026-12-11: "at the home screen, the admin should be
 * seeing... a red line beeping of people in extended shifts... if the admin
 * confirmed their shift... their name goes out of that place... if the
 * admin stop it... they will not have access again until admin will restart
 * them... the admin cannot stop any shift until the admin enter their own
 * PIN." And the same day, "learn and approve": the system suggests each
 * person's pattern; the admin or the matron approves it with one tap.
 *
 * Only the admin sees the extended shifts (Allow and End shift are the
 * admin's). The matron sees the patterns to approve. The database checks
 * both again.
 *
 * Never: show anything when there is nothing to decide. Never end a shift
 * without the admin's PIN.
 */
'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRemembered } from '@/lib/cache/useRemembered'
import type { SupabaseClient } from '@supabase/supabase-js'
import FloatingWindow from '@/components/confirm/FloatingWindow'
import windowStyles from '@/components/confirm/FloatingWindow.module.css'
import PinWindow from './PinWindow'
import styles from './shifts.module.css'
import { roleLabel } from '@/lib/auth/roles'
import type { StaffMember } from '@/lib/auth/session'
import {
  EXTENDED_WHY,
  HOURS_OFF_CHOICES,
  HOURS_ON_CHOICES,
  approvePattern,
  dayAndTime,
  decideShift,
  hoursWords,
  loadExtendedShifts,
  loadSuggestions,
  type ExtendedShift,
  type Suggestion,
} from '@/lib/shifts/shifts'

type Asking =
  | { kind: 'decide'; shift: ExtendedShift }
  | { kind: 'pin'; shift: ExtendedShift; choice: 'allow' | 'end' }
  | { kind: 'change'; suggestion: Suggestion }
  | null

export default function ShiftWatchCard({
  client,
  staff,
  emptyText,
}: {
  client: SupabaseClient
  staff: StaffMember
  // The Shifts page says this when nothing waits; Home shows nothing.
  emptyText?: string
}) {
  const isAdmin = staff.can_admin
  const supervises = isAdmin || staff.role === 'matron'
  const [extended, setExtended] = useRemembered<ExtendedShift[]>(staff.id, 'shifts-extended', [])
  const [suggestions, setSuggestions] = useRemembered<Suggestion[]>(staff.id, 'shifts-learned', [])
  const [asking, setAsking] = useState<Asking>(null)
  const [saving, setSaving] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  // ===== 1. Read them, now and every 30 seconds =====
  const load = useCallback(async () => {
    if (!supervises) return
    const [found, learned] = await Promise.all([
      isAdmin ? loadExtendedShifts(client) : Promise.resolve([]),
      loadSuggestions(client),
    ])
    setExtended(found)
    setSuggestions(learned)
  }, [client, isAdmin, supervises, setExtended, setSuggestions])

  useEffect(() => {
    // A moment after the screen draws, not during it.
    const first = window.setTimeout(() => void load(), 0)
    const timer = window.setInterval(() => void load(), 30_000)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(timer)
    }
  }, [load])

  async function approve(suggestion: Suggestion, hoursOn: number, hoursOff: number) {
    setSaving(suggestion.staffId)
    setProblem(null)
    const result = await approvePattern(client, suggestion.staffId, hoursOn, hoursOff)
    setSaving(null)
    if (result) {
      setProblem(result)
      return
    }
    setAsking(null)
    await load()
  }

  if (!supervises) return null
  if (extended.length === 0 && suggestions.length === 0)
    return emptyText ? <p className={styles.empty}>{emptyText}</p> : null

  // ===== 2. The card =====
  return (
    <div className={styles.watch}>
      {extended.map((shift) => (
        <button
          key={shift.id}
          type="button"
          className={styles.redLine}
          onClick={() => setAsking({ kind: 'decide', shift })}
        >
          <span className={styles.pulse} aria-hidden="true" />
          <span className={styles.lineText}>
            <b>{shift.name} · Extended shift</b>
            <small>
              {roleLabel(shift.role)} · {EXTENDED_WHY[shift.why]} · ends{' '}
              {dayAndTime(new Date(shift.endsAt))}
            </small>
          </span>
          <span className={styles.lineGo}>Decide</span>
        </button>
      ))}

      {suggestions.map((suggestion) => (
        <div key={suggestion.staffId} className={styles.suggestion}>
          <p>
            <b>{suggestion.name}</b> usually works {hoursWords(suggestion.hoursOn)}, then{' '}
            {hoursWords(suggestion.hoursOff)} off. Use this as their shift?
          </p>
          <div className={styles.barButtons}>
            <button
              type="button"
              className={styles.barButton}
              disabled={saving !== null}
              onClick={() => setAsking({ kind: 'change', suggestion })}
            >
              Change
            </button>
            <button
              type="button"
              className={`${styles.barButton} ${styles.barPrimary}`}
              disabled={saving !== null}
              onClick={() => void approve(suggestion, suggestion.hoursOn, suggestion.hoursOff)}
            >
              {saving === suggestion.staffId ? 'Saving…' : 'Approve'}
            </button>
          </div>
        </div>
      ))}
      {problem && asking === null ? <p className={windowStyles.problem}>{problem}</p> : null}

      {/* ===== 3. Allow, or End shift ===== */}
      {asking?.kind === 'decide' ? (
        <FloatingWindow
          title={`${asking.shift.name}: extended shift`}
          why={`${EXTENDED_WHY[asking.shift.why]}. Started ${dayAndTime(new Date(asking.shift.startedAt))}, now ends ${dayAndTime(new Date(asking.shift.endsAt))}. Allow it, or end the shift? If you end it, ${asking.shift.name} cannot sign in until you restart them on Admin, Staff.`}
          onClose={() => setAsking(null)}
        >
          <div className={windowStyles.buttons}>
            <button
              type="button"
              className={windowStyles.button}
              onClick={() => setAsking({ kind: 'pin', shift: asking.shift, choice: 'end' })}
            >
              End shift
            </button>
            <button
              type="button"
              className={`${windowStyles.button} ${windowStyles.primary}`}
              onClick={() => setAsking({ kind: 'pin', shift: asking.shift, choice: 'allow' })}
            >
              Allow
            </button>
          </div>
        </FloatingWindow>
      ) : null}
      {asking?.kind === 'pin' ? (
        <PinWindow
          title={
            asking.choice === 'end'
              ? `End ${asking.shift.name}'s shift?`
              : 'Allow the extended shift?'
          }
          why={
            asking.choice === 'end'
              ? `${asking.shift.name} is signed out and cannot sign in until you restart them. Type your PIN to confirm.`
              : `${asking.shift.name} carries on working, and leaves this list. Type your PIN to confirm.`
          }
          action={asking.choice === 'end' ? 'End shift' : 'Allow'}
          danger={asking.choice === 'end'}
          run={(pin) => decideShift(client, asking.shift.id, asking.choice, pin)}
          onDone={() => {
            setAsking(null)
            void load()
          }}
          onCancel={() => setAsking(null)}
        />
      ) : null}

      {/* ===== 4. Change a learned pattern before approving it ===== */}
      {asking?.kind === 'change' ? (
        <ChangePattern
          suggestion={asking.suggestion}
          saving={saving !== null}
          problem={problem}
          onCancel={() => {
            setProblem(null)
            setAsking(null)
          }}
          onSave={(hoursOn, hoursOff) => void approve(asking.suggestion, hoursOn, hoursOff)}
        />
      ) : null}
    </div>
  )
}

// Up to 8 choices: quick buttons (CLAUDE.md section 7).
function ChangePattern({
  suggestion,
  saving,
  problem,
  onCancel,
  onSave,
}: {
  suggestion: Suggestion
  saving: boolean
  problem: string | null
  onCancel: () => void
  onSave: (hoursOn: number, hoursOff: number) => void
}) {
  const onChoices = HOURS_ON_CHOICES.includes(suggestion.hoursOn)
    ? HOURS_ON_CHOICES
    : [suggestion.hoursOn, ...HOURS_ON_CHOICES]
  const offChoices = HOURS_OFF_CHOICES.includes(suggestion.hoursOff)
    ? HOURS_OFF_CHOICES
    : [suggestion.hoursOff, ...HOURS_OFF_CHOICES]
  const [hoursOn, setHoursOn] = useState(suggestion.hoursOn)
  const [hoursOff, setHoursOff] = useState(suggestion.hoursOff)

  return (
    <FloatingWindow
      title={`${suggestion.name}'s shift`}
      why="How long they work, then how long they rest. Longer than this counts as an extended shift."
      onClose={onCancel}
    >
      <b>Works</b>
      <div className={windowStyles.choices}>
        {onChoices.map((hours) => (
          <button
            key={hours}
            type="button"
            className={hours === hoursOn ? windowStyles.choiceOn : windowStyles.choice}
            aria-pressed={hours === hoursOn}
            onClick={() => setHoursOn(hours)}
          >
            {hoursWords(hours)}
          </button>
        ))}
      </div>
      <b>Then rests</b>
      <div className={windowStyles.choices}>
        {offChoices.map((hours) => (
          <button
            key={hours}
            type="button"
            className={hours === hoursOff ? windowStyles.choiceOn : windowStyles.choice}
            aria-pressed={hours === hoursOff}
            onClick={() => setHoursOff(hours)}
          >
            {hoursWords(hours)}
          </button>
        ))}
      </div>
      {problem ? <p className={windowStyles.problem}>{problem}</p> : null}
      <div className={windowStyles.buttons}>
        <button type="button" className={windowStyles.button} disabled={saving} onClick={onCancel}>
          Cancel
        </button>
        <button
          type="button"
          className={`${windowStyles.button} ${windowStyles.primary}`}
          disabled={saving}
          onClick={() => onSave(hoursOn, hoursOff)}
        >
          {saving ? 'Saving…' : 'Approve'}
        </button>
      </div>
    </FloatingWindow>
  )
}
