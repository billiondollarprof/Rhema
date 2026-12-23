/*
 * record/_parts/Births.tsx: the mother's due date and Baby born, and the
 * baby's vaccines, inside the medical record (requests 323, 324 and 325,
 * 2026-12-15).
 *
 * Why: Anthony's design. The nurse picks how far gone the mother is
 * (months, then weeks and days if she knows them) and the app shows at
 * once the days left and the probable birth date. Baby born shows at any
 * time while she is expecting (request 326: a baby can come early). Baby born is for a baby born alive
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
 *
 * Its pieces are in births/ (request 363, 2026-12-23).
 */
'use client'
import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { onChange } from '@/lib/live/changes'
import {
  dayWords,
  daysBetween,
  dueWords,
  loadPregnancy,
  type PregnancyNow,
} from '@/lib/record/births'
import chartStyles from './chart.module.css'
import consultStyles from './consultation/consultation.module.css'
import buttons from '../../_parts/patients.module.css'
import { type Props, today, sexWords } from './births/fields'
import { HowFarGone, BabyBornWindow, EndedWindow } from './births/PregnancyWindows'

// Kept reachable from here, so nobody who uses them had to change.
export { VaccinesSection } from './births/Vaccines'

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

  return (
    <section className={chartStyles.planBanner} aria-label="Pregnancy">
      <span>Pregnancy</span>

      {/* The countdown, and Baby born at any time (Anthony, 2026-12-15,
          request 326: a baby can come early). */}
      {expecting && left !== null ? (
        <>
          <b className={left < 0 ? consultStyles.overdue : undefined}>
            {dueWords(left)} · probable birth date {dayWords(expecting.due_on)}
          </b>
          <small>
            Picked as {expecting.gone_months} months
            {expecting.gone_weeks ? `, ${expecting.gone_weeks} weeks` : ''}
            {expecting.gone_days ? `, ${expecting.gone_days} days` : ''} gone.
            {left < 0 ? ' Record the birth when the baby is born.' : ''}
          </small>
          <div className={buttons.buttons}>
            <button
              type="button"
              className={`${buttons.button} ${buttons.primary}`}
              onClick={() => setAsking('born')}
            >
              Baby born
            </button>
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
            <div key={baby.baby_id} className={consultStyles.babyRow}>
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
