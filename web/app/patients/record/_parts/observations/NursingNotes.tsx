/*
 * The nursing notes on a record.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: read or save a record outside the database rules.
 */
'use client'

import { useState } from 'react'
import Line from '../Line'
import { useDraft } from '@/lib/drafts/drafts'
import DraftBack from '@/components/drafts/DraftBack'
import Section, { EmptyLine } from '../Section'
import styles from '../record.module.css'
import lineStyles from '../lines.module.css'
import recordFileStyles from '../files.module.css'
import { addLine, when, stillCorrectable } from '@/lib/record/record'
import { type Props, voidedOf } from './shared'

// ===== 2. Nursing notes =====
export function NursingNotesSection({ client, staffId, patientId, record, reload }: Props) {
  const [adding, setAdding] = useState(false)
  // A title, then the note (Anthony, 2026-11-16: "let's add title and then
  // the body becomes the note").
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [problem, setProblem] = useState<string | null>(null)

  // The unsaved note, kept 30 minutes on this device (request 227j).
  const draft = useDraft({
    staffId,
    name: `nursing-${patientId}`,
    value: { title, note },
    isEmpty: (typed) => !typed.title.trim() && !typed.note.trim(),
    restore: (typed) => {
      setTitle(typed.title)
      setNote(typed.note)
      setAdding(true)
    },
  })

  async function add() {
    if (!note.trim()) {
      setProblem('Write the note first.')
      return
    }
    const result = await addLine(client, 'nursing_notes', {
      patient_id: patientId,
      title: title.trim() || null,
      note: note.trim(),
      written_by: staffId,
    })
    if (result) setProblem(result)
    else {
      setAdding(false)
      setTitle('')
      setNote('')
      setProblem(null)
      draft.clear()
      reload()
    }
  }

  return (
    <Section title="Nursing notes" count={record.nursingNotes.filter((n) => !n.voided_at).length}>
      {record.nursingNotes.length === 0 ? <EmptyLine text="No nursing notes yet." /> : null}
      {record.nursingNotes.map((line) => (
        <Line
          key={line.id}
          what={
            <span className={lineStyles.note}>
              {line.title ? <b className={recordFileStyles.noteTitle}>{line.title}</b> : null}
              {line.note}
            </span>
          }
          meta={`${line.author?.full_name ?? 'Staff'}, ${when(line.created_at)}`}
          voided={voidedOf(line)}
          voidable={{
            client,
            table: 'nursing_notes',
            id: line.id,
            staffId,
            onDone: reload,
            // Correct: the same words, ready to fix, for 15 minutes after
            // writing (request 227j); after that only Void.
            onCorrect: stillCorrectable(line.created_at)
              ? () => {
                  setTitle(line.title ?? '')
                  setNote(line.note)
                  setAdding(true)
                }
              : undefined,
          }}
        />
      ))}
      {adding ? (
        <div className={styles.form}>
          {draft.restoredAt ? (
            <DraftBack
              savedAt={draft.restoredAt}
              what="nursing note"
              onContinue={draft.keep}
              onDiscard={() => {
                setTitle('')
                setNote('')
                draft.clear()
              }}
            />
          ) : null}
          <div className={lineStyles.field}>
            <label htmlFor="nursing-title">Title (optional)</label>
            <input
              id="nursing-title"
              className={lineStyles.input}
              maxLength={120}
              placeholder="e.g. Night check"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className={lineStyles.field}>
            <label htmlFor="nursing-note">Note</label>
            <textarea
              id="nursing-note"
              className={lineStyles.input}
              maxLength={4000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          {problem ? <p className={styles.error}>{problem}</p> : null}
          <div className={styles.actions}>
            <button className={`${lineStyles.small} ${lineStyles.primary}`} onClick={add}>
              Save note
            </button>
            <button
              className={lineStyles.small}
              onClick={() => {
                setAdding(false)
                setTitle('')
                setNote('')
                draft.clear()
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className={styles.actions}>
          <button className={lineStyles.small} onClick={() => setAdding(true)}>
            + Add a note
          </button>
        </div>
      )}
    </Section>
  )
}
