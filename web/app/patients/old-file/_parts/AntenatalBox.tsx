/*
 * The antenatal details of an old file.
 *
 * Why: lifted out of a page that had grown past 500 lines (request 363, 2026-12-23).
 *      It draws and tells the page; the page keeps the data and the saving.
 * Never: read or save anything by itself.
 */
'use client'

import SearchSelect from '@/components/options/SearchSelect'
import styles from '../../_parts/patients.module.css'
import fileStyles from '../../_parts/files.module.css'
import payStyles from '../../_parts/payments/payments.module.css'
import { ANTENATAL_EDUCATION, ANTENATAL_MARITAL, ANTENATAL_RELIGION } from '@/lib/patients/patients'

export function AntenatalBox({
  emptyAntenatal,
  antenatal,
  setAnte,
}: {
  emptyAntenatal: {
    client_marital_status: string
    client_religion: string
    client_education: string
    client_occupation: string
    kin_occupation: string
    kin_religion: string
    kin_education: string
    kin_age: string
  }
  antenatal: {
    client_marital_status: string
    client_religion: string
    client_education: string
    client_occupation: string
    kin_occupation: string
    kin_religion: string
    kin_education: string
    kin_age: string
  }
  setAnte: (
    key:
      | 'client_marital_status'
      | 'client_religion'
      | 'client_education'
      | 'client_occupation'
      | 'kin_occupation'
      | 'kin_religion'
      | 'kin_education'
      | 'kin_age',
  ) => (value: string) => void
}) {
  return (
    <div className={payStyles.anteBox}>
      <b>Antenatal details</b>
      <div className={fileStyles.fields2}>
        {(
          [
            ['client_marital_status', 'Marital status', ANTENATAL_MARITAL, false],
            ['client_religion', 'Religion', ANTENATAL_RELIGION, true],
            ['client_education', 'Level of education', ANTENATAL_EDUCATION, true],
          ] as [keyof typeof emptyAntenatal, string, string[], boolean][]
        ).map(([key, label, answers, other]) => (
          <div key={key} className={styles.field}>
            <label htmlFor={`old-${key}`}>{label}</label>
            <SearchSelect
              id={`old-${key}`}
              value={antenatal[key]}
              placeholder="Choose"
              options={answers.map((answer) => ({ value: answer, label: answer }))}
              onChange={setAnte(key)}
              onOther={other ? (typed) => typed && setAnte(key)(typed) : undefined}
            />
          </div>
        ))}
        <div className={styles.field}>
          <label htmlFor="old-client_occupation">Occupation</label>
          <input
            id="old-client_occupation"
            className={styles.input}
            maxLength={80}
            placeholder="e.g. Trader"
            value={antenatal.client_occupation}
            onChange={(event) => setAnte('client_occupation')(event.target.value)}
          />
        </div>
      </div>
      <b>Next of kin</b>
      <div className={fileStyles.fields2}>
        <div className={styles.field}>
          <label htmlFor="old-kin_occupation">Occupation</label>
          <input
            id="old-kin_occupation"
            className={styles.input}
            maxLength={80}
            placeholder="e.g. Driver"
            value={antenatal.kin_occupation}
            onChange={(event) => setAnte('kin_occupation')(event.target.value)}
          />
        </div>
        {(
          [
            ['kin_religion', 'Religion', ANTENATAL_RELIGION],
            ['kin_education', 'Level of education', ANTENATAL_EDUCATION],
          ] as [keyof typeof emptyAntenatal, string, string[]][]
        ).map(([key, label, answers]) => (
          <div key={key} className={styles.field}>
            <label htmlFor={`old-${key}`}>{label}</label>
            <SearchSelect
              id={`old-${key}`}
              value={antenatal[key]}
              placeholder="Choose"
              options={answers.map((answer) => ({ value: answer, label: answer }))}
              onChange={setAnte(key)}
              onOther={(typed) => typed && setAnte(key)(typed)}
            />
          </div>
        ))}
        <div className={styles.field}>
          <label htmlFor="old-kin_age">Age</label>
          <input
            id="old-kin_age"
            className={styles.input}
            inputMode="numeric"
            placeholder="e.g. 40"
            value={antenatal.kin_age}
            onChange={(event) =>
              setAnte('kin_age')(event.target.value.replace(/\D/g, '').slice(0, 3))
            }
          />
        </div>
      </div>
    </div>
  )
}
