/*
 * record/_parts/Medications.tsx: current medications and doses given.
 *
 * Why: the hospital's note ("EMR where the records of their medications
 * they're currently taking is; this is for the nursing station") and
 * Anthony, 2026-10-29: a medicine is active (green), suspended (orange) or
 * stopped (red); every change says who, when and why; each dose given has
 * the exact time and the nurse who gave it.
 *
 * Sections in this file:
 *   1. Medications: the list, Add a medicine, and per medicine: Give dose,
 *      Suspend, Resume, Stop, Void. Adding asks for how many days; the
 *      doses work out from how often (the doctor can change them), and a
 *      doctor, the matron or anybody in a consulting room types the price
 *      of one dose, for the bill (request 240, 2026-11-23). The price fills
 *      in from the drug's standard price; a new one is offered as the
 *      standard after adding (request 247: "the system should be
 *      learning").
 *   2. Doses given: newest first, and Add a dose not on the list.
 *
 * Never: change a medicine's status without a reason, or record a dose in
 * another person's name (the database refuses both).
 *
 * Its pieces are in medications/ (request 363, 2026-12-23).
 */
'use client'
import { useEffect, useState } from 'react'
import MedicinePicker from '@/components/medicines/MedicinePicker'
import OptionSelect from '@/components/options/OptionSelect'
import SearchSelect from '@/components/options/SearchSelect'
import { ROUTES } from '@/lib/record/signers'
import { medicineWords } from '@/lib/medicines/medicines'
import { useAuth } from '@/lib/auth/session'
import { setsPrices } from '@/lib/auth/roles'
import { courseDoses, givenCount } from '@/lib/record/doses'
import { amountWrong, loadPrices, priceOf, readAmount, type Price } from '@/lib/prices/prices'
import MakeStandard, { type Candidate } from '@/components/orders/MakeStandard'
import Section, { EmptyLine } from './Section'
import styles from './record.module.css'
import lineStyles from './lines.module.css'
import chartStyles from './chart.module.css'
import { countWrong } from '@/lib/forms/wrong'
import { addLine, type MedicationStatus } from '@/lib/record/record'
import { type Props } from './medications/shared'
import { MedicationLine } from './medications/MedicationLine'

// Kept reachable from here, so nobody who uses them had to change.
export { DosesSection } from './medications/DosesSection'

// ===== 1. Medications =====
// bare: shown inside the medication chart, opened in place by "Add,
// suspend or stop a medicine" (Anthony, 2026-11-17, request 221a: "why
// doesn't it open the charts?"), so no card of its own.
export function MedicationsSection({
  client,
  staffId,
  patientId,
  record,
  reload,
  bare = false,
}: Props & { bare?: boolean }) {
  const [adding, setAdding] = useState(false)
  // The medicine and its strength come from the picker.
  const [medicine, setMedicine] = useState('')
  const [strength, setStrength] = useState('')
  const [dose, setDose] = useState('')
  const [howOften, setHowOften] = useState('')
  // IV, IM, Oral... (request 224).
  const [route, setRoute] = useState('')
  // The course and its price (request 240). Doses: typed, else worked out.
  const [days, setDays] = useState('')
  const [typedDoses, setTypedDoses] = useState<string | null>(null)
  const [price, setPrice] = useState('')
  // The price box was typed in: a medicine chosen after does not refill it.
  const [priceTyped, setPriceTyped] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const { staff } = useAuth()
  const prices = staff ? setsPrices(staff) : false
  // The standard prices, read when the form opens (request 247), and the
  // price to offer as standard after adding.
  const [list, setList] = useState<Price[]>([])
  const [toStandard, setToStandard] = useState<Candidate[]>([])
  useEffect(() => {
    if (!adding || !prices) return
    let current = true
    void loadPrices(client).then((found) => {
      if (current && found) setList(found)
    })
    return () => {
      current = false
    }
  }, [adding, prices, client])
  const workedOut = courseDoses(howOften, Number(days) || null)
  const doses = typedDoses ?? (workedOut ? String(workedOut) : '')

  // Active first, then suspended, then stopped, voided last.
  const order: Record<MedicationStatus, number> = { active: 0, suspended: 1, stopped: 2 }
  const sorted = [...record.medications].sort(
    (a, b) =>
      Number(Boolean(a.voided_at)) - Number(Boolean(b.voided_at)) ||
      order[a.status] - order[b.status],
  )
  const live = record.medications.filter((m) => !m.voided_at && m.status !== 'stopped').length

  async function add() {
    if (medicine.trim().length < 2) {
      setProblem('Choose the medicine.')
      return
    }
    const dosePrice = price.trim() ? readAmount(price) : null
    if (price.trim() && dosePrice === null) {
      setProblem('Type the price of one dose in naira, like 2,500, or leave it empty.')
      return
    }
    const result = await addLine(client, 'patient_medications', {
      patient_id: patientId,
      medicine: medicineWords(medicine.trim(), strength.trim()),
      dose: dose.trim() || null,
      route: route.trim() || null,
      how_often: howOften.trim() || null,
      days: Number(days) || null,
      doses: Number(doses) || null,
      ...(prices && dosePrice ? { dose_price: dosePrice } : {}),
      added_by: staffId,
    })
    if (result) setProblem(result)
    else {
      // A price new, or not the standard: offer it as the standard (247).
      const name = medicineWords(medicine.trim(), strength.trim())
      const now = priceOf(list, 'drug', name)
      setToStandard(
        prices && dosePrice && dosePrice !== now
          ? [{ kind: 'drug', item: name, amount: dosePrice, now }]
          : [],
      )
      setPriceTyped(false)
      setAdding(false)
      setMedicine('')
      setStrength('')
      setDose('')
      setRoute('')
      setHowOften('')
      setDays('')
      setTypedDoses(null)
      setPrice('')
      setProblem(null)
      reload()
    }
  }

  const body = (
    <>
      {sorted.length === 0 ? <EmptyLine text="No medicines recorded." /> : null}
      {sorted.map((medication) => (
        <MedicationLine
          key={medication.id}
          medication={medication}
          lastChange={record.statusChanges.find((change) => change.medication_id === medication.id)}
          given={givenCount(medication, record.doses)}
          client={client}
          staffId={staffId}
          patientId={patientId}
          reload={reload}
          canGive={!bare}
        />
      ))}
      {adding ? (
        <div className={styles.form}>
          <div className={lineStyles.fields}>
            <div className={`${lineStyles.field} ${lineStyles.fieldWide}`}>
              <label htmlFor="med-name">Medicine</label>
              <MedicinePicker
                client={client}
                staffId={staffId}
                id="med-name"
                name={medicine}
                strength={strength}
                onChange={(name, picked) => {
                  setMedicine(name)
                  setStrength(picked)
                  // The drug's standard price fills in, unless one was typed.
                  const known = priceOf(list, 'drug', medicineWords(name, picked))
                  if (!priceTyped) setPrice(known ? String(known) : '')
                }}
              />
            </div>
            <div className={lineStyles.field}>
              <label htmlFor="med-dose">Dose</label>
              <OptionSelect
                client={client}
                staffId={staffId}
                list="dose"
                id="med-dose"
                value={dose}
                onChange={setDose}
                placeholder="Choose the dose"
                otherLabel="Type the dose"
              />
            </div>
            <div className={lineStyles.field}>
              <label htmlFor="med-route">Route</label>
              <SearchSelect
                id="med-route"
                value={route}
                placeholder="IV, IM, Oral…"
                options={ROUTES.map((one) => ({ value: one, label: one }))}
                onChange={setRoute}
                onOther={(typed) => typed && setRoute(typed)}
              />
            </div>
            <div className={lineStyles.field}>
              <label htmlFor="med-often">How often</label>
              <OptionSelect
                client={client}
                staffId={staffId}
                list="frequency"
                id="med-often"
                value={howOften}
                onChange={setHowOften}
                placeholder="Choose how often"
                otherLabel="Type how often"
              />
            </div>
            {/* The course (request 240): days, then the doses worked out. */}
            <div className={lineStyles.field}>
              <label htmlFor="med-days">For how many days</label>
              <input
                id="med-days"
                className={lineStyles.input}
                inputMode="numeric"
                placeholder="e.g. 5"
                aria-invalid={countWrong(days, 1, 365) ? 'true' : undefined}
                value={days}
                onChange={(event) => setDays(event.target.value.replace(/\D/g, '').slice(0, 3))}
              />
            </div>
            <div className={lineStyles.field}>
              <label htmlFor="med-doses">Doses in all</label>
              <input
                id="med-doses"
                className={lineStyles.input}
                inputMode="numeric"
                placeholder="e.g. 10"
                aria-invalid={countWrong(doses, 1, 1000) ? 'true' : undefined}
                value={doses}
                onChange={(event) =>
                  setTypedDoses(event.target.value.replace(/\D/g, '').slice(0, 4))
                }
              />
            </div>
            {prices ? (
              <div className={lineStyles.field}>
                <label htmlFor="med-price">Price of one dose ₦ (optional)</label>
                <input
                  id="med-price"
                  className={lineStyles.input}
                  inputMode="decimal"
                  placeholder="e.g. 2,500"
                  aria-invalid={amountWrong(price) ? 'true' : undefined}
                  value={price}
                  onChange={(event) => {
                    setPriceTyped(true)
                    setPrice(event.target.value.replace(/[^\d.,\s]/g, ''))
                  }}
                />
              </div>
            ) : null}
          </div>
          {/* A wrong number shows red, and says what to type (request 252). */}
          {countWrong(days, 1, 365) ||
          countWrong(doses, 1, 1000) ||
          (prices && amountWrong(price)) ? (
            <p className={styles.error}>
              The box in red is wrong: days from 1 to 365, doses from 1 to 1,000, and the price in
              naira, like 2,500.
            </p>
          ) : null}
          {problem ? <p className={styles.error}>{problem}</p> : null}
          <div className={styles.actions}>
            <button className={`${lineStyles.small} ${lineStyles.primary}`} onClick={add}>
              Add medicine
            </button>
            <button className={lineStyles.small} onClick={() => setAdding(false)}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className={styles.actions}>
          {/* After adding: "Make these the standard prices?" (request 247). */}
          {toStandard.length ? <MakeStandard client={client} candidates={toStandard} /> : null}
          <button
            className={lineStyles.small}
            onClick={() => {
              setToStandard([])
              setAdding(true)
            }}
          >
            + Add a medicine
          </button>
        </div>
      )}
    </>
  )
  return bare ? (
    <div id="record-medications" className={chartStyles.manage}>
      {body}
    </div>
  ) : (
    <Section title="Current medications" count={live} open id="record-medications">
      {body}
    </Section>
  )
}
