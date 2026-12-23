/*
 * The mother's history on the antenatal card.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: read or save a record outside the database rules.
 */
'use client'

import { useState } from 'react'
import styles from '../record.module.css'
import lineStyles from '../lines.module.css'
import recordFileStyles from '../files.module.css'
import OptionSelect from '@/components/options/OptionSelect'
import { SURGERIES, saveBooking, type Booking } from '@/lib/record/antenatal'
import { type Props, Choices } from './visitParts'

// ===== 5. Medical and surgical history =====
export function HistoryPart({
  client,
  staffId,
  patientId,
  onDone,
  booking,
}: Props & { booking: Booking | null }) {
  const [editing, setEditing] = useState(false)
  const [yes, setYes] = useState<string[]>(booking?.history_yes ?? [])
  const [surgery, setSurgery] = useState(booking?.surgery_type ?? '')
  const [reason, setReason] = useState(booking?.surgery_reason ?? '')
  const [problem, setProblem] = useState<string | null>(null)
  const [typingSurgery, setTypingSurgery] = useState(false)

  // One more history line, typed or picked, once only.
  function addHistory(item: string) {
    const words = item.trim().slice(0, 120)
    if (words && !yes.some((had) => had.toLowerCase() === words.toLowerCase())) {
      setYes([...yes, words])
    }
  }

  async function save() {
    const result = await saveBooking(
      client,
      patientId,
      staffId,
      {
        history_asked: true,
        history_yes: yes,
        surgery_type: surgery || null,
        surgery_reason: reason.trim() || null,
      },
      Boolean(booking),
    )
    if (result) setProblem(result)
    else {
      setEditing(false)
      setProblem(null)
      onDone()
    }
  }

  if (!editing) {
    return (
      <div className={styles.form}>
        <b>Medical and surgical history</b>
        <p className={styles.muted}>
          {!booking?.history_asked
            ? 'Not asked yet.'
            : booking.history_yes.length
              ? `Medical: ${booking.history_yes.join(', ')}`
              : 'Medical: Nil'}
          {booking?.surgery_type ? (
            <>
              <br />
              Surgical: {booking.surgery_type}
              {booking.surgery_reason ? ` (${booking.surgery_reason})` : ''}
            </>
          ) : booking?.history_asked ? (
            <>
              <br />
              Surgical: Nil
            </>
          ) : null}
        </p>
        <div className={styles.actions}>
          <button className={lineStyles.small} onClick={() => setEditing(true)}>
            {booking?.history_asked ? 'Edit' : 'Ask now'}
          </button>
        </div>
      </div>
    )
  }
  return (
    <div className={styles.form}>
      <b>Medical history</b>
      {/* More than 8 choices: a drop down with a search box, and Other to
          type one that is missing (CLAUDE.md "Pick, never type", request
          254). Each one chosen shows under it; tap it to take it off. */}
      <div className={`${lineStyles.field} ${lineStyles.fieldWide}`}>
        <label htmlFor="history-pick">Choose each one she has had. Leave empty for Nil.</label>
        {/* The hospital's list (pick_options, antenatal_history): Other
            types one that is missing, with "Save it to the list for
            everybody", so next time it is one tap (CLAUDE.md, 254). */}
        <OptionSelect
          client={client}
          staffId={staffId}
          list="antenatal_history"
          id="history-pick"
          value=""
          onChange={addHistory}
          placeholder="Choose"
          otherLabel="Type it"
        />
        {yes.length ? (
          <div className={lineStyles.chips} role="group" aria-label="Medical history">
            {yes.map((item) => (
              <button
                key={item}
                type="button"
                className={lineStyles.chip}
                aria-pressed
                aria-label={`Remove ${item}`}
                onClick={() => setYes(yes.filter((had) => had !== item))}
              >
                {item} ✕
              </button>
            ))}
          </div>
        ) : (
          <p className={styles.muted}>Nil so far.</p>
        )}
      </div>
      {/* Up to 8 choices: quick buttons, and Other to type one (254). */}
      <Choices
        label="Surgical history (leave empty for Nil)"
        options={[...SURGERIES, ...(surgery && !SURGERIES.includes(surgery) ? [surgery] : [])]}
        value={surgery}
        onChange={(value) => {
          setTypingSurgery(false)
          setSurgery(value)
        }}
      />
      {typingSurgery ? (
        <div className={lineStyles.field}>
          <label htmlFor="surgery-other">Other surgery</label>
          <input
            id="surgery-other"
            className={lineStyles.input}
            autoFocus
            maxLength={120}
            value={surgery}
            onChange={(event) => setSurgery(event.target.value)}
          />
        </div>
      ) : (
        <button
          type="button"
          className={recordFileStyles.linkButton}
          onClick={() => {
            setSurgery('')
            setTypingSurgery(true)
          }}
        >
          Other surgery
        </button>
      )}
      {surgery ? (
        <div className={lineStyles.field}>
          <label htmlFor="surgery-reason">Reason (optional)</label>
          <input
            id="surgery-reason"
            className={lineStyles.input}
            maxLength={300}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </div>
      ) : null}
      {problem ? <p className={styles.error}>{problem}</p> : null}
      <div className={styles.actions}>
        <button className={`${lineStyles.small} ${lineStyles.primary}`} onClick={save}>
          Save
        </button>
        <button className={lineStyles.small} onClick={() => setEditing(false)}>
          Cancel
        </button>
      </div>
    </div>
  )
}
