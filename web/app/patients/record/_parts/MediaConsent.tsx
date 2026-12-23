/*
 * record/_parts/MediaConsent.tsx: "Consent to video for social media", in
 * the antenatal record beside the operation consent (request 340).
 *
 * Why: Anthony, 2026-12-17: the hospital posts videos on TikTok and its
 * website, so before a mother is filmed, her consent is ticked here, with
 * the date, the way the operation consent is.
 *
 * Never: save it without the tick, or change it once saved. A wrong one is
 * voided with a reason (the database refuses anything else).
 */
'use client'

import { serverNow } from '@/lib/time/serverTime'
import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import Line from './Line'
import Section, { EmptyLine } from './Section'
import styles from './record.module.css'
import lineStyles from './lines.module.css'
import { addLine, openingIsOld, when } from '@/lib/record/record'
import { loadMediaConsents, type MediaConsent } from '@/lib/record/antenatal'
import { onChange } from '@/lib/live/changes'

type Props = { client: SupabaseClient; staffId: string; patientId: number }

// Today, by the internet's clock (request 225).
const today = () => serverNow().toISOString().slice(0, 10)
const dateWords = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

export default function MediaConsentSection({ client, staffId, patientId }: Props) {
  // ===== 1. Read, and read again when anybody saves =====
  const [consents, setConsents] = useState<MediaConsent[] | null>(null)
  const load = useCallback(async () => {
    if (openingIsOld()) return
    setConsents(await loadMediaConsents(client, patientId))
  }, [client, patientId])
  useEffect(() => {
    const first = window.setTimeout(() => void load(), 0)
    const stop = onChange(client, 'records', () => void load())
    return () => {
      window.clearTimeout(first)
      stop()
    }
  }, [client, load])

  // ===== 2. Record a new consent =====
  const [adding, setAdding] = useState(false)
  const [ticked, setTicked] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function add() {
    if (!ticked) {
      setProblem('Tick the consent box. It stands for the signature.')
      return
    }
    setSaving(true)
    const answer = await addLine(client, 'media_consents', {
      patient_id: patientId,
      consent_ticked: true,
      consented_on: today(),
      recorded_by: staffId,
    })
    setSaving(false)
    setProblem(answer)
    if (!answer) {
      setAdding(false)
      setTicked(false)
      void load()
    }
  }

  // ===== 3. The section =====
  return (
    <Section
      title="Consent to video for social media"
      count={(consents ?? []).filter((one) => !one.voided_at).length}
    >
      {consents && consents.length === 0 ? <EmptyLine text="No consent recorded." /> : null}
      {(consents ?? []).map((line) => (
        <Line
          key={line.id}
          what={
            <>
              <b>May appear in the hospital’s videos</b>
              <br />
              <span className={styles.muted}>Gave permission, {dateWords(line.consented_on)}</span>
            </>
          }
          status={<span className={`${lineStyles.pill} ${lineStyles.green}`}>Consented</span>}
          meta={`Recorded by ${line.recorder?.full_name ?? 'staff'}, ${when(line.created_at)}`}
          voided={
            line.voided_at ? { reason: line.void_reason, by: line.voider?.full_name ?? null } : null
          }
          voidable={{
            client,
            table: 'media_consents',
            id: line.id,
            staffId,
            onDone: () => void load(),
          }}
        />
      ))}
      {adding ? (
        <label className={lineStyles.checkbox}>
          <input
            type="checkbox"
            checked={ticked}
            onChange={(event) => setTicked(event.target.checked)}
          />
          The patient agrees to be filmed, and to the video being shown on the hospital’s website,
          TikTok, Instagram and Facebook. (Today, {dateWords(today())})
        </label>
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
            <button
              className={lineStyles.small}
              onClick={() => {
                setAdding(false)
                setTicked(false)
                setProblem(null)
              }}
            >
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
