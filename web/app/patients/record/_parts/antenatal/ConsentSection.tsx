/*
 * The consent the patient gave, on the antenatal card.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: show consent that was not given.
 */
'use client'

import { useCallback, useEffect, useState } from 'react'
import Line from '../Line'
import Section, { EmptyLine } from '../Section'
import styles from '../record.module.css'
import lineStyles from '../lines.module.css'
import { addLine, openingIsOld, when } from '@/lib/record/record'
import { loadConsents, storeSignature, type Consent } from '@/lib/record/antenatal'
import { onChange } from '@/lib/live/changes'
import { openFile } from '@/lib/files/files'
import { type Props, today, dateWords, voidedOf, Field } from './fields'

// ===== 3. Consent for an operation (every patient) =====
export function ConsentSection({ client, staffId, patientId }: Props) {
  const [consents, setConsents] = useState<Consent[] | null>(null)
  // Kept, not emptied, past 12 hours since opening (request 248).
  const load = useCallback(async () => {
    if (openingIsOld()) return
    setConsents(await loadConsents(client, patientId))
  }, [client, patientId])
  useEffect(() => {
    // First read straight after the screen shows, then again whenever
    // anybody saves something (request 157).
    const first = window.setTimeout(() => void load(), 0)
    const stop = onChange(client, 'records', () => void load())
    return () => {
      window.clearTimeout(first)
      stop()
    }
  }, [client, load])

  const empty = {
    consenting_name: '',
    operation: '',
    relationship: '',
    address: '',
    witness_name: '',
  }
  const [adding, setAdding] = useState(false)
  const [values, setValues] = useState(empty)
  const [ticked, setTicked] = useState(false)
  const [witnessTicked, setWitnessTicked] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  // The scanned signature or signed form, optional (request 227l).
  const [scan, setScan] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)
  const set = (key: keyof typeof empty) => (value: string) =>
    setValues((now) => ({ ...now, [key]: value }))

  async function add() {
    if (values.consenting_name.trim().length < 2 || values.operation.trim().length < 2) {
      setProblem('Type the name of the person giving consent, and the operation.')
      return
    }
    if (!ticked) {
      setProblem('Tick the consent box. It stands for the signature.')
      return
    }
    const witness = values.witness_name.trim()
    // The database takes a witness name of 2 letters or more (request 248).
    if (witness.length === 1) {
      setProblem('Type the witness name in full, or leave it empty.')
      return
    }
    if (witness && !witnessTicked) {
      setProblem('Tick the witness box, or leave the witness name empty.')
      return
    }
    // The scan first: shrunk on this phone, kept with the patient's files.
    setSaving(true)
    let signatureKey: string | null = null
    if (scan) {
      const stored = await storeSignature(client, patientId, scan, values.operation)
      if (typeof stored === 'string') {
        setSaving(false)
        setProblem(stored)
        return
      }
      signatureKey = stored.key
    }
    const answer = await addLine(client, 'operation_consents', {
      patient_id: patientId,
      consenting_name: values.consenting_name.trim(),
      operation: values.operation.trim(),
      relationship: values.relationship.trim() || null,
      address: values.address.trim() || null,
      consent_ticked: true,
      consented_on: today(),
      witness_name: witness || null,
      witness_ticked: Boolean(witness) && witnessTicked,
      witnessed_on: witness ? today() : null,
      recorded_by: staffId,
      ...(signatureKey ? { signature_key: signatureKey } : {}),
    })
    setSaving(false)
    setProblem(answer)
    if (!answer) {
      setAdding(false)
      setValues(empty)
      setTicked(false)
      setWitnessTicked(false)
      setScan(null)
      void load()
    }
  }

  return (
    <Section
      title="Consent for an operation"
      count={(consents ?? []).filter((one) => !one.voided_at).length}
    >
      {consents && consents.length === 0 ? <EmptyLine text="No consent recorded." /> : null}
      {(consents ?? []).map((line) => (
        <Line
          key={line.id}
          what={
            <>
              <b>{line.operation}</b>
              <br />
              <span className={styles.muted}>
                {line.consenting_name}
                {line.relationship ? ` (${line.relationship})` : ''} gave permission,{' '}
                {dateWords(line.consented_on)}
                {line.witness_name
                  ? ` · witness ${line.witness_name}, ${dateWords(line.witnessed_on)}`
                  : ''}
              </span>
            </>
          }
          status={<span className={`${lineStyles.pill} ${lineStyles.green}`}>Consented</span>}
          meta={`Recorded by ${line.recorder?.full_name ?? 'staff'}, ${when(line.created_at)}`}
          voided={voidedOf(line)}
          actions={
            line.signature_key ? (
              <button
                type="button"
                className={lineStyles.small}
                onClick={() => void openFile(client, line.signature_key as string)}
              >
                View signature
              </button>
            ) : undefined
          }
          voidable={{
            client,
            table: 'operation_consents',
            id: line.id,
            staffId,
            onDone: () => void load(),
          }}
        />
      ))}
      {adding ? (
        <div className={styles.form}>
          <div className={lineStyles.fields}>
            <Field
              id="oc-name"
              label="Name of the person giving consent"
              invalid={
                problem?.startsWith('Type the name of the person') &&
                values.consenting_name.trim().length < 2
              }
              value={values.consenting_name}
              onChange={set('consenting_name')}
            />
            <Field
              id="oc-operation"
              label="Operation"
              placeholder="e.g. Caesarean section"
              invalid={
                problem?.startsWith('Type the name of the person') &&
                values.operation.trim().length < 2
              }
              value={values.operation}
              onChange={set('operation')}
            />
            <Field
              id="oc-relationship"
              label="Relationship to patient"
              placeholder="e.g. Self, Husband"
              value={values.relationship}
              onChange={set('relationship')}
            />
            <Field
              id="oc-address"
              label="Address"
              value={values.address}
              onChange={set('address')}
            />
          </div>
          <label className={lineStyles.checkbox}>
            <input
              type="checkbox"
              checked={ticked}
              onChange={(event) => setTicked(event.target.checked)}
            />
            I give permission for this operation, and leave the extent of the surgery and
            anaesthesia to the discretion of the doctor. (Today, {dateWords(today())})
          </label>
          <div className={lineStyles.fields}>
            <Field
              id="oc-witness"
              label="Witness name (optional)"
              invalid={problem === 'Type the witness name in full, or leave it empty.'}
              value={values.witness_name}
              onChange={set('witness_name')}
            />
          </div>
          {/* The scanned signature or signed form (request 227l): shrunk to
              a few kilobytes on this phone; still over 500 KB, refused. */}
          <div className={lineStyles.field}>
            <label htmlFor="oc-scan">Signed form or signature (optional)</label>
            <input
              id="oc-scan"
              type="file"
              accept="image/*,application/pdf"
              className={lineStyles.input}
              onChange={(event) => setScan(event.target.files?.[0] ?? null)}
            />
            <small className={styles.muted}>
              A photo or scan. It is made small before it is sent.
            </small>
          </div>
          {values.witness_name.trim() ? (
            <label className={lineStyles.checkbox}>
              <input
                type="checkbox"
                checked={witnessTicked}
                onChange={(event) => setWitnessTicked(event.target.checked)}
              />
              I witnessed this consent. (Today, {dateWords(today())})
            </label>
          ) : null}
        </div>
      ) : null}
      {problem ? <p className={styles.error}>{problem}</p> : null}
      <div className={styles.actions}>
        {adding ? (
          <>
            <button
              className={`${lineStyles.small} ${lineStyles.primary}`}
              disabled={saving}
              onClick={add}
            >
              {saving ? 'Saving…' : 'Save consent'}
            </button>
            <button className={lineStyles.small} onClick={() => setAdding(false)}>
              Cancel
            </button>
          </>
        ) : (
          <button className={lineStyles.small} onClick={() => setAdding(true)}>
            + Record a consent
          </button>
        )}
      </div>
    </Section>
  )
}
