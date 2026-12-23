/*
 * record/_parts/AntenatalVisits.tsx: the antenatal card's visit table, the
 * woman's own details, her histories, and the due date from the last period.
 *
 * Why: Anthony, 2026-11-16, with photos of the card from the midwife
 * (Consultant Room 2): "they do palpation... height of fundus... we need to
 * add columns for the palpation... check if we already have those data." And:
 * "limit the typing to the bare minimum." So almost everything is picked:
 * presentation, position, urine, oedema, the routine drugs, the return visit.
 *
 * Sections in this file:
 *   1. Small helpers (choice buttons, the due date).
 *   2. DueDate: the expected date of delivery and today's weeks, from the
 *      last menstrual period (Naegele: 280 days).
 *   3. VisitsPart: the visits, newest first, and Add a visit. Since
 *      2026-11-24 (request 246) every number is picked from a list, the
 *      readings already taken in Vital signs today fill themselves in, and
 *      the drugs come from the medicine list: the ones nurses ticked Given
 *      on the medication chart since the last visit are already chosen.
 *   4. ClientPart: marital status, religion, education, occupation, tribe.
 *   5. HistoryPart: the medical history ticklist and the surgical history.
 *
 * Never: save a visit in another person's name (the database refuses it), or
 * change one after it is saved (a wrong one is voided with a reason).
 *
 * Its pieces are in antenatal/ (request 363, 2026-12-23).
 */
'use client'
import { serverNow } from '@/lib/time/serverTime'
import { useState } from 'react'
import Line from './Line'
import { EmptyLine } from './Section'
import styles from './record.module.css'
import lineStyles from './lines.module.css'
import { addLine, type DoseGiven, type Vitals } from '@/lib/record/record'
import MedicinePicker from '@/components/medicines/MedicinePicker'
import { RANGES } from './Observations'
import {
  DIPSTICK,
  OEDEMA,
  POSITIONS,
  PRESENTATIONS,
  type Booking,
  type Pregnancy,
  type Visit,
} from '@/lib/record/antenatal'
import type { Allergy, Profile } from '@/lib/record/record'
import {
  LAB_NAMES,
  dipstickWords,
  newestNumber,
  newestValue,
  type LabLine,
} from '@/lib/record/fromLab'
import {
  type Props,
  EMPTY,
  dayOf,
  numberProblem,
  today,
  numberOrNull,
  dateWords,
  visitWords,
  PickBox,
  CARD_RANGES,
  Choices,
  inDays,
} from './antenatal/visitParts'
import { AtAGlance } from './antenatal/AtAGlance'

// Kept reachable from here, so nobody who uses them had to change.
export { DueDate } from './antenatal/visitParts'
export { ClientPart } from './antenatal/ClientPart'
export { HistoryPart } from './antenatal/HistoryPart'

export function VisitsPart({
  client,
  staffId,
  patientId,
  onDone,
  visits,
  vitals = [],
  doses = [],
  lab = [],
  profile = null,
  allergies = [],
  booking = null,
  pregnancies = [],
}: Props & {
  visits: Visit[]
  vitals?: Vitals[]
  doses?: DoseGiven[]
  // Request 256: what is already in the record, shown and used, not typed.
  lab?: LabLine[]
  profile?: Profile | null
  allergies?: Allergy[]
  booking?: Booking | null
  pregnancies?: Pregnancy[]
}) {
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState(EMPTY)
  const [drugs, setDrugs] = useState<string[]>([])
  // Where the filled in readings came from, to say so on the form.
  const [fromVitals, setFromVitals] = useState<string | null>(null)
  // The medicine being picked, before it joins the drugs given.
  const [pickName, setPickName] = useState('')
  const [pickStrength, setPickStrength] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  // The box holding a value the database would refuse, shown red (252).
  const [wrongKey, setWrongKey] = useState<keyof typeof EMPTY | null>(null)
  const set = (key: keyof typeof EMPTY) => (value: string) => {
    // Changing the red box takes the red off; it is checked again on Save.
    if (wrongKey === key) setWrongKey(null)
    setForm({ ...form, [key]: value })
  }

  // ===== 3a. Open the form, with what is already known filled in =====
  // Nothing typed twice (request 246): today's vital signs give the BP,
  // pulse, respiration and weight, and the medicines nurses ticked Given on
  // the medication chart since the last visit are already chosen. Every one
  // can still be changed before saving.
  function startVisit() {
    const todayIs = dayOf(serverNow().toISOString())
    // The newest reading of each kind taken today, not voided.
    const todays = vitals
      .filter((row) => !row.voided_at && dayOf(row.recorded_at) === todayIs)
      .sort((a, b) => b.recorded_at.localeCompare(a.recorded_at))
    const newest = <T,>(pick: (row: Vitals) => T | null): string => {
      const found = todays.find((row) => pick(row) !== null && pick(row) !== undefined)
      return found ? String(pick(found)) : ''
    }
    // From the lab (request 256): HB in the last 4 weeks, urine in the
    // last week. A word the visit does not take is left for her to pick.
    const hb = newestNumber(lab, LAB_NAMES.hb, 28)
    const protein = newestValue(lab, LAB_NAMES.protein, 7)
    const sugar = newestValue(lab, LAB_NAMES.sugar, 7)
    const filled = {
      ...EMPTY,
      systolic: newest((row) => row.systolic),
      diastolic: newest((row) => row.diastolic),
      pulse: newest((row) => row.pulse),
      respiration: newest((row) => row.breathing_rate),
      weight: newest((row) => row.weight_kg),
      hb: hb?.value ?? '',
      protein: (protein && dipstickWords(protein.value)) ?? '',
      sugar: (sugar && dipstickWords(sugar.value)) ?? '',
    }
    setForm(filled)
    const sources = [
      todays.length
        ? `today's vital signs (${todays[0].signer?.full_name ?? todays[0].recorder?.full_name ?? 'staff'})`
        : '',
      hb || filled.protein || filled.sugar ? 'the lab results' : '',
    ].filter(Boolean)
    setFromVitals(
      sources.length ? `Filled in from ${sources.join(' and ')}. Change any that are wrong.` : null,
    )
    // Medicines given since the last visit (or in the last 4 weeks).
    const lastVisit = visits.find((visit) => !visit.voided_at)
    const since = lastVisit
      ? new Date(lastVisit.created_at).getTime()
      : serverNow().getTime() - 28 * 24 * 60 * 60 * 1000
    const given: string[] = []
    for (const dose of doses) {
      if (dose.voided_at || dose.not_given_reason) continue
      if (new Date(dose.given_at).getTime() < since) continue
      if (!given.includes(dose.medicine)) given.push(dose.medicine)
    }
    setDrugs(given)
    setPickName('')
    setPickStrength('')
    setProblem(null)
    setWrongKey(null)
    setAdding(true)
  }

  // A medicine picked from the list joins the drugs given.
  function pickMedicine(name: string, strength: string) {
    const words = [name, strength].filter(Boolean).join(' ').trim()
    if (words && !drugs.includes(words)) setDrugs([...drugs, words])
    setPickName('')
    setPickStrength('')
  }

  async function save() {
    // Checked here first, so the words name the reading (request 248).
    const wrong = numberProblem(form)
    setWrongKey(wrong?.key ?? null)
    if (wrong) {
      setProblem(wrong.words)
      return
    }
    const anything =
      Object.entries(form).some(([, value]) => value.trim() !== '') || drugs.length > 0
    if (!anything) {
      setProblem('Fill in at least one reading before saving.')
      return
    }
    const result = await addLine(client, 'antenatal_visits', {
      patient_id: patientId,
      visit_on: today(),
      fundal_height: numberOrNull(form.fundal),
      presentation: form.presentation || null,
      position: form.position || null,
      foetal_heart: numberOrNull(form.fhr),
      urine_protein: form.protein || null,
      urine_sugar: form.sugar || null,
      systolic: numberOrNull(form.systolic),
      diastolic: numberOrNull(form.diastolic),
      pulse: numberOrNull(form.pulse),
      respiration: numberOrNull(form.respiration),
      weight_kg: numberOrNull(form.weight),
      hb: numberOrNull(form.hb),
      oedema: form.oedema || null,
      drugs_given: drugs,
      remark: form.remark.trim() || null,
      return_on: form.returnOn || null,
      recorded_by: staffId,
    })
    if (result) setProblem(result)
    else {
      setAdding(false)
      setForm(EMPTY)
      setDrugs([])
      setProblem(null)
      onDone()
    }
  }

  return (
    <div className={styles.form}>
      {/* ===== 3b. At a glance (request 256): everything she needs for the
          visit, from wherever it was written, so she never scrolls or types
          it twice. ===== */}
      <AtAGlance
        profile={profile}
        allergies={allergies}
        booking={booking}
        pregnancies={pregnancies}
        lab={lab}
        visits={visits}
      />
      <b>Visits</b>
      {visits.length === 0 ? <EmptyLine text="No visits recorded yet." /> : null}
      {visits.map((visit) => (
        <Line
          key={visit.id}
          what={<b>{dateWords(visit.visit_on)}</b>}
          meta={`Examined by ${visit.recorder?.full_name ?? 'staff'}${visit.return_on ? ` · Return ${dateWords(visit.return_on)}` : ''}`}
          voided={
            visit.voided_at
              ? { reason: visit.void_reason, by: visit.voider?.full_name ?? null }
              : null
          }
          voidable={{ client, table: 'antenatal_visits', id: visit.id, staffId, onDone }}
        >
          <p className={lineStyles.note}>
            {visitWords(visit) || 'No readings'}
            {visit.drugs_given.length ? (
              <>
                <br />
                Drugs given: {visit.drugs_given.join(', ')}
              </>
            ) : null}
            {visit.remark ? (
              <>
                <br />
                Remark: {visit.remark}
              </>
            ) : null}
          </p>
        </Line>
      ))}
      {adding ? (
        <div className={styles.form}>
          <b>Palpation</b>
          <div className={lineStyles.fields}>
            <PickBox
              id="v-fundal"
              label="Height of fundus (weeks)"
              range={CARD_RANGES.fundal}
              value={form.fundal}
              onChange={set('fundal')}
              invalid={wrongKey === 'fundal'}
            />
            <PickBox
              id="v-fhr"
              label="Foetal heart rate (bpm)"
              range={CARD_RANGES.fhr}
              value={form.fhr}
              onChange={set('fhr')}
              invalid={wrongKey === 'fhr'}
            />
            <Choices
              label="Presentation"
              options={PRESENTATIONS}
              value={form.presentation}
              onChange={set('presentation')}
            />
            <Choices
              label="Position"
              options={POSITIONS}
              value={form.position}
              onChange={set('position')}
            />
          </div>
          <b>Readings</b>
          {fromVitals ? <p className={styles.muted}>{fromVitals}</p> : null}
          <div className={lineStyles.fields}>
            <PickBox
              id="v-sys"
              label="BP top"
              range={RANGES.systolic}
              value={form.systolic}
              onChange={set('systolic')}
              invalid={wrongKey === 'systolic'}
            />
            <PickBox
              id="v-dia"
              label="BP bottom"
              range={RANGES.diastolic}
              value={form.diastolic}
              onChange={set('diastolic')}
              invalid={wrongKey === 'diastolic'}
            />
            <PickBox
              id="v-pulse"
              label="Pulse (bpm)"
              range={RANGES.pulse}
              value={form.pulse}
              onChange={set('pulse')}
              invalid={wrongKey === 'pulse'}
            />
            <PickBox
              id="v-resp"
              label="Respiration (/min)"
              range={RANGES.breathing_rate}
              value={form.respiration}
              onChange={set('respiration')}
              invalid={wrongKey === 'respiration'}
            />
            <PickBox
              id="v-weight"
              label="Weight (kg)"
              range={RANGES.weight_kg}
              value={form.weight}
              onChange={set('weight')}
              invalid={wrongKey === 'weight'}
            />
            <PickBox
              id="v-hb"
              label="Hb (g/dL)"
              range={CARD_RANGES.hb}
              value={form.hb}
              onChange={set('hb')}
              invalid={wrongKey === 'hb'}
            />
            <Choices
              label="Urine protein"
              options={DIPSTICK}
              value={form.protein}
              onChange={set('protein')}
            />
            <Choices
              label="Urine sugar"
              options={DIPSTICK}
              value={form.sugar}
              onChange={set('sugar')}
            />
            <Choices label="Oedema" options={OEDEMA} value={form.oedema} onChange={set('oedema')} />
          </div>
          {/* Drugs given: a drop down of the hospital's medicine list, with
              Other for one that is missing (request 246). The ones chosen
              show under it; tap one to take it off. */}
          <div className={`${lineStyles.field} ${lineStyles.fieldWide}`}>
            <label htmlFor="v-drug">Drugs given</label>
            <MedicinePicker
              client={client}
              staffId={staffId}
              id="v-drug"
              name={pickName}
              strength={pickStrength}
              onChange={(name, strength) => {
                // A medicine with several strengths comes first with its name
                // only; the strength is chosen next, then it joins the list.
                if (name && strength) pickMedicine(name, strength)
                else {
                  setPickName(name)
                  setPickStrength(strength)
                }
              }}
              placeholder="Type the first letters"
            />
            {/* A medicine with no strength on the list joins it with a tap. */}
            {pickName && !pickStrength ? (
              <button
                type="button"
                className={lineStyles.small}
                onClick={() => pickMedicine(pickName, '')}
              >
                Add {pickName} without a strength
              </button>
            ) : null}
            {drugs.length ? (
              <div className={lineStyles.chips} role="group" aria-label="Drugs chosen">
                {drugs.map((drug) => (
                  <button
                    key={drug}
                    type="button"
                    className={lineStyles.chip}
                    aria-pressed
                    aria-label={`Remove ${drug}`}
                    onClick={() => setDrugs(drugs.filter((d) => d !== drug))}
                  >
                    {drug} ✕
                  </button>
                ))}
              </div>
            ) : (
              <p className={styles.muted}>No drugs chosen yet.</p>
            )}
          </div>
          <Choices
            label="Remark"
            options={['Well', 'Refer to the doctor', 'Admit']}
            value={form.remark}
            onChange={set('remark')}
          />
          <div className={`${lineStyles.field} ${lineStyles.fieldWide}`}>
            <span>Comes back</span>
            <div className={lineStyles.chips} role="group" aria-label="Comes back">
              {[
                ['In 1 week', 7],
                ['In 2 weeks', 14],
                ['In 4 weeks', 28],
              ].map(([words, days]) => (
                <button
                  key={words}
                  type="button"
                  className={lineStyles.chip}
                  aria-pressed={form.returnOn === inDays(days as number)}
                  onClick={() => set('returnOn')(inDays(days as number))}
                >
                  {words}
                </button>
              ))}
              <input
                aria-label="Return date"
                className={lineStyles.input}
                type="date"
                min={today()}
                value={form.returnOn}
                onChange={(event) => set('returnOn')(event.target.value)}
              />
            </div>
          </div>
          {problem ? <p className={styles.error}>{problem}</p> : null}
          <div className={styles.actions}>
            <button className={`${lineStyles.small} ${lineStyles.primary}`} onClick={save}>
              Save visit
            </button>
            <button className={lineStyles.small} onClick={() => setAdding(false)}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className={styles.actions}>
          <button className={lineStyles.small} onClick={startVisit}>
            + Add a visit
          </button>
        </div>
      )}
    </div>
  )
}
