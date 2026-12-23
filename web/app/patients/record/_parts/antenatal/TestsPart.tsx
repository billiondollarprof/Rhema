/*
 * The antenatal card's tests.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: read or save a record outside the database rules.
 */
'use client'

import { useState } from 'react'
import Line from '../Line'
import { EmptyLine } from '../Section'
import styles from '../record.module.css'
import lineStyles from '../lines.module.css'
import { addLine, type Profile } from '@/lib/record/record'
import {
  LAB_NAMES,
  newestValue,
  shortBloodGroup,
  type Found,
  type LabLine,
} from '@/lib/record/fromLab'
import { TEST_WORDS, testWords, type AntenatalTest } from '@/lib/record/antenatal'
import { type PartProps, today, dateWords, voidedOf, Field } from './fields'

// 2c. The routine tests
export function TestsPart({
  client,
  staffId,
  patientId,
  tests,
  onDone,
  lab,
  profile,
}: PartProps & { tests: AntenatalTest[]; lab: LabLine[]; profile: Profile | null }) {
  const [adding, setAdding] = useState(false)
  const [test, setTest] = useState('pcv')
  // Already done by the lab, or already in the record: shown, not typed
  // again (request 256). The newest of each, with the day it was done.
  const fromLab: [string, Found | null][] = [
    ['PCV', newestValue(lab, LAB_NAMES.pcv)],
    ['RVS', newestValue(lab, LAB_NAMES.rvs)],
    [
      'Blood group',
      profile?.blood_group
        ? { value: profile.blood_group, at: '' }
        : newestValue(lab, LAB_NAMES.bloodGroup),
    ],
    [
      'Genotype',
      profile?.genotype
        ? { value: profile.genotype, at: '' }
        : newestValue(lab, LAB_NAMES.genotype),
    ],
    ['Hepatitis B', newestValue(lab, LAB_NAMES.hepatitisB)],
    ['Hepatitis C', newestValue(lab, LAB_NAMES.hepatitisC)],
    ['Urine protein', newestValue(lab, LAB_NAMES.protein)],
    ['Urine sugar', newestValue(lab, LAB_NAMES.sugar)],
  ]
  const known = fromLab.filter((pair): pair is [string, Found] => pair[1] !== null)
  const [result, setResult] = useState('')
  const [testedOn, setTestedOn] = useState(today())
  const [problem, setProblem] = useState<string | null>(null)
  async function add() {
    if (!result.trim()) {
      setProblem('Type the result.')
      return
    }
    if (testedOn && testedOn > today()) {
      setProblem('The date done cannot be in the future.')
      return
    }
    const answer = await addLine(client, 'antenatal_tests', {
      patient_id: patientId,
      test,
      result: result.trim(),
      tested_on: testedOn || null,
      recorded_by: staffId,
    })
    setProblem(answer)
    if (!answer) {
      setAdding(false)
      setResult('')
      onDone()
    }
  }
  return (
    <div className={styles.form}>
      <b>Routine tests</b>
      {known.length ? (
        <dl className={lineStyles.readings} aria-label="From the lab and the record">
          {known.map(([name, found]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>
                {name === 'Blood group' ? shortBloodGroup(found.value) : found.value}
                {found.at ? <small className={styles.muted}> · {dateWords(found.at)}</small> : null}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      {known.length ? (
        <p className={styles.muted}>From the lab and the record. Add only a test done elsewhere.</p>
      ) : null}
      {tests.length === 0 && known.length === 0 ? (
        <EmptyLine text="No tests recorded yet." />
      ) : null}
      {tests.map((line) => (
        <Line
          key={line.id}
          what={
            <>
              <b>{testWords(line.test)}</b>: {line.result}
            </>
          }
          meta={`Done ${dateWords(line.tested_on)} · recorded by ${line.recorder?.full_name ?? 'staff'}`}
          voided={voidedOf(line)}
          voidable={{ client, table: 'antenatal_tests', id: line.id, staffId, onDone }}
        />
      ))}
      {adding ? (
        <div className={lineStyles.fields}>
          <div className={lineStyles.field}>
            <label htmlFor="an-test">Test</label>
            <select
              id="an-test"
              className={lineStyles.input}
              value={test}
              onChange={(event) => setTest(event.target.value)}
            >
              {TEST_WORDS.map(([key, words]) => (
                <option key={key} value={key}>
                  {words}
                </option>
              ))}
            </select>
          </div>
          <Field
            id="an-result"
            label="Result"
            invalid={problem === 'Type the result.'}
            value={result}
            onChange={setResult}
          />
          <Field
            id="an-tested-on"
            label="Date done"
            type="date"
            max={today()}
            invalid={problem === 'The date done cannot be in the future.'}
            value={testedOn}
            onChange={setTestedOn}
          />
        </div>
      ) : null}
      {problem ? <p className={styles.error}>{problem}</p> : null}
      <div className={styles.actions}>
        {adding ? (
          <>
            <button className={`${lineStyles.small} ${lineStyles.primary}`} onClick={add}>
              Save test
            </button>
            <button className={lineStyles.small} onClick={() => setAdding(false)}>
              Cancel
            </button>
          </>
        ) : (
          <button className={lineStyles.small} onClick={() => setAdding(true)}>
            + Add a test result
          </button>
        )}
      </div>
    </div>
  )
}
