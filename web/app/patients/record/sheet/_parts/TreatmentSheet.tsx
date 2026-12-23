/*
 * The treatment sheet: the medicines and every dose, day by day.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: read or save a record outside the database rules.
 */
'use client'

import { useEffect, useMemo, useState } from 'react'
import styles from '../sheet.module.css'
import OptionSelect from '@/components/options/OptionSelect'
import SearchSelect, { type SelectOption } from '@/components/options/SearchSelect'
import {
  groupMedicines,
  knownMedicines,
  loadMedicines,
  medicineWords,
} from '@/lib/medicines/medicines'
import { addLine } from '@/lib/record/record'
import { ROUTES, WARD_EVENTS } from '@/lib/record/signers'
import { useDraft } from '@/lib/drafts/drafts'
import DraftBack from '@/components/drafts/DraftBack'
import { type SheetProps, localNow, byDay, timeWords } from './shared'

// ===== 3. The treatment sheet =====
// One table, like the ward's paper sheet: the headings, the new line to fill
// in, then every line written, newest first, by day (request 225: "as time
// goes on... they are supposed to add").
export function TreatmentSheet({ client, staffId, patientId, record, me, reload }: SheetProps) {
  // One entry row; "+ Add another row" adds more, saved together (request
  // 227b, 2026-11-18: "a place where they can add plus to add another row").
  // time null: the time is when Save is tapped (the database's clock). A
  // value: changed by hand.
  type Entry = {
    key: number
    drug: string
    dose: string
    route: string
    medicationId: number | null
    time: string | null
  }
  const blank = (key: number): Entry => ({
    key,
    drug: '',
    dose: '',
    route: '',
    medicationId: null,
    time: null,
  })
  const [entries, setEntries] = useState<Entry[]>([blank(0)])
  const [nextKey, setNextKey] = useState(1)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [medicines, setMedicines] = useState(() => knownMedicines(staffId))
  useEffect(() => {
    void loadMedicines(client, staffId).then((fresh) => fresh && setMedicines(fresh))
  }, [client, staffId])

  // Unsaved rows, kept 30 minutes on this device (request 227j).
  const draft = useDraft({
    staffId,
    name: `sheet-drugs-${patientId}`,
    value: entries,
    isEmpty: (rows) => rows.every((row) => !row.drug.trim() && !row.time),
    restore: (rows) => {
      if (!rows.length) return
      setEntries(rows)
      setNextKey(Math.max(...rows.map((row) => row.key)) + 1)
    },
  })

  // On the chart first, then the ward's events, then the medicine list.
  const charted = record.medications.filter((m) => !m.voided_at && m.status === 'active')
  const options = useMemo<SelectOption[]>(() => {
    const chart = charted.map((m) => ({
      value: m.medicine,
      label: m.medicine,
      group: 'On the chart',
      note: [m.dose, m.route].filter(Boolean).join(' · ') || undefined,
    }))
    const events = WARD_EVENTS.map((event) => ({
      value: event,
      label: event,
      group: 'Ward events',
    }))
    const list = groupMedicines(medicines.filter((m) => m.kind === 'medicine')).flatMap((name) =>
      name.strengths.map((one) => {
        const words = medicineWords(name.name, one.strength ?? '')
        return { value: words, label: words, group: 'Medicine list' }
      }),
    )
    return [...chart, ...events, ...list]
  }, [charted, medicines])

  // Change one row, by its key.
  function change(key: number, part: Partial<Entry>) {
    setEntries((rows) => rows.map((row) => (row.key === key ? { ...row, ...part } : row)))
  }

  function choose(row: Entry, drug: string) {
    const fromChart = charted.find((m) => m.medicine === drug)
    change(row.key, {
      drug,
      medicationId: fromChart?.id ?? null,
      dose: fromChart?.dose ?? row.dose,
      route: fromChart?.route ?? row.route,
    })
  }

  // Save every filled row, top to bottom. A row that fails stays, so
  // nothing typed is lost; the saved ones go.
  async function save() {
    const filled = entries.filter((row) => row.drug.trim() || row.dose.trim() || row.time)
    if (filled.length === 0 || filled.some((row) => row.drug.trim().length < 2)) {
      setProblem('Choose or type the drug, fluid or event on each row.')
      return
    }
    setBusy(true)
    setProblem(null)
    const left: Entry[] = []
    let failure: string | null = null
    for (const row of filled) {
      // Who: the person signed in, always (request 225). When: the
      // database's clock, unless the time was changed by hand.
      const result = await addLine(client, 'medications_given', {
        patient_id: patientId,
        medication_id: row.medicationId,
        medicine: row.drug.trim(),
        dose: row.dose.trim() || null,
        route: row.route.trim() || null,
        ...(row.time ? { given_at: new Date(row.time).toISOString() } : {}),
        given_by: staffId,
      })
      if (result) {
        left.push(row)
        failure = result
      }
    }
    setBusy(false)
    reload()
    if (left.length) {
      setEntries(left)
      setProblem(failure)
      return
    }
    setEntries([blank(nextKey)])
    setNextKey(nextKey + 1)
    draft.clear()
  }

  const lines = record.doses.filter((dose) => !dose.voided_at)

  return (
    <section className={styles.table} aria-label="Treatment sheet">
      <div className={`${styles.row} ${styles.drugRow} ${styles.headRow}`} role="row">
        <span>Time</span>
        <span>Drug, fluid or event</span>
        <span>Dose</span>
        <span>Route</span>
        <span>Sign</span>
      </div>

      {/* ----- The new rows ----- */}
      {draft.restoredAt ? (
        <DraftBack
          savedAt={draft.restoredAt}
          what="treatment sheet"
          onContinue={draft.keep}
          onDiscard={() => {
            setEntries([blank(nextKey)])
            setNextKey(nextKey + 1)
            draft.clear()
          }}
        />
      ) : null}
      {entries.map((row, at) => (
        <div
          key={row.key}
          className={`${styles.row} ${styles.drugRow} ${styles.entryRow}`}
          role="row"
        >
          <div className={styles.cell}>
            <span className={styles.label}>Time</span>
            {row.time === null ? (
              <button
                type="button"
                className={styles.timeNow}
                onClick={() => change(row.key, { time: localNow() })}
              >
                Now
              </button>
            ) : (
              <input
                type="datetime-local"
                className={styles.input}
                aria-label={`Time, row ${at + 1}`}
                max={localNow()}
                value={row.time}
                onChange={(event) => change(row.key, { time: event.target.value })}
              />
            )}
          </div>
          <div className={styles.cell}>
            <label className={styles.label} htmlFor={`sheet-drug-${row.key}`}>
              Drug, fluid or event
            </label>
            <SearchSelect
              id={`sheet-drug-${row.key}`}
              value={row.drug}
              placeholder="Pick or type"
              options={options}
              // Always a search box, so a nurse can type straight away.
              searchFrom={0}
              onChange={(drug) => choose(row, drug)}
              onOther={(typed) => typed && change(row.key, { drug: typed, medicationId: null })}
            />
          </div>
          <div className={styles.cell}>
            <label className={styles.label} htmlFor={`sheet-dose-${row.key}`}>
              Dose
            </label>
            <OptionSelect
              client={client}
              staffId={staffId}
              list="dose"
              id={`sheet-dose-${row.key}`}
              value={row.dose}
              onChange={(dose) => change(row.key, { dose })}
              placeholder="Pick or type"
              otherLabel="Type the dose"
            />
          </div>
          <div className={styles.cell}>
            <label className={styles.label} htmlFor={`sheet-route-${row.key}`}>
              Route
            </label>
            <SearchSelect
              id={`sheet-route-${row.key}`}
              value={row.route}
              placeholder="IV, IM…"
              options={ROUTES.map((route) => ({ value: route, label: route }))}
              searchFrom={0}
              onChange={(route) => change(row.key, { route })}
              onOther={(typed) => typed && change(row.key, { route: typed })}
            />
          </div>
          <div className={styles.cell}>
            <span className={styles.label}>Sign</span>
            <span className={styles.me}>{me}</span>
            {entries.length > 1 ? (
              <button
                type="button"
                className={`${styles.button} ${styles.removeRow}`}
                onClick={() => setEntries(entries.filter((one) => one.key !== row.key))}
              >
                Remove row
              </button>
            ) : null}
          </div>
        </div>
      ))}
      <div className={styles.entryFoot}>
        {problem ? <p className={styles.error}>{problem}</p> : <span />}
        <div className={styles.entryButtons}>
          <button
            type="button"
            className={styles.button}
            disabled={entries.length >= 20}
            onClick={() => {
              setEntries([...entries, blank(nextKey)])
              setNextKey(nextKey + 1)
            }}
          >
            + Add another row
          </button>
          {entries.some((row) => row.drug || row.time || row.dose) ? (
            <button
              type="button"
              className={styles.button}
              onClick={() => {
                setEntries([blank(nextKey)])
                setNextKey(nextKey + 1)
                setProblem(null)
                draft.clear()
              }}
            >
              Clear
            </button>
          ) : null}
          <button
            type="button"
            className={`${styles.button} ${styles.primary}`}
            disabled={busy}
            onClick={save}
          >
            {busy ? 'Saving…' : entries.length > 1 ? `Save ${entries.length} lines` : 'Save line'}
          </button>
        </div>
      </div>

      {/* ----- Every line written, newest first, by day ----- */}
      {lines.length === 0 ? <p className={styles.none}>Nothing written yet.</p> : null}
      {byDay(lines, (dose) => dose.given_at).map(([day, rows]) => (
        <div key={day} role="rowgroup">
          <div className={styles.dayRow}>{day}</div>
          {rows.map((dose) => {
            const event = WARD_EVENTS.includes(dose.medicine)
            return (
              <div key={dose.id} className={`${styles.row} ${styles.drugRow}`} role="row">
                <span className={styles.time}>{timeWords(dose.given_at)}</span>
                <span className={event ? styles.event : styles.strong}>{dose.medicine}</span>
                <span className={dose.not_given_reason ? styles.event : undefined}>
                  {dose.not_given_reason
                    ? `Not given: ${dose.not_given_reason}`
                    : (dose.dose ?? '')}
                </span>
                <span>{dose.route ?? ''}</span>
                <span>{dose.signer?.full_name ?? dose.giver?.full_name ?? 'Staff'}</span>
              </div>
            )
          })}
        </div>
      ))}
    </section>
  )
}
