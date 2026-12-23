/*
 * record/_parts/Consultation.tsx: the doctor's consultation note.
 *
 * Why: the director, 2026-11-16 (request 217c, Anthony's yes 218b): "there
 * is no proper place where I can write my medical findings... symptoms,
 * examination findings, then diagnosis, then treatment plan... so that when
 * I forward it to the nurses... they will follow the treatment plan."
 *
 * How it goes for the doctor:
 *   1. In a consulting room the note sits open at the top of the record.
 *   2. Four boxes in the order a doctor thinks: Symptoms and history,
 *      Examination findings, Diagnosis, Treatment plan. Under each box is a
 *      drop down of common words with a search (lib/record/phrases.ts,
 *      request 220d); choosing one adds it to the box. Typing still works.
 *   3. Medicines for the chart: choose the medicine, the dose and how often,
 *      once. They go onto the medication chart on Save, so a nurse never
 *      picks them again. A medicine needs no note (request 220c): Save with
 *      only medicines adds them alone.
 *   3b. Prescription and Request lab (request 227d): each opens in place
 *      and sends on its own, the same forms as the record's Prescribe and
 *      Request lab buttons. The note being written is not touched.
 *   4. Save. Then "Send to the nurses" moves the patient to a nursing room;
 *      the nurses see the treatment plan at the top of the record. "Request
 *      lab" sits beside it (request 219c, number 5).
 *
 * The four boxes are the same four the database always had (complaint,
 * findings, assessment, plan), so old notes read with the new names.
 *
 * Who writes: whoever has a consulting room, a doctor, nurse or matron
 * (Anthony, 2026-11-10). Everybody with the record reads. The database
 * decides it again.
 *
 * Void and Correct only on a consultant's own notes (request 229,
 * 2026-11-20): another consultant reads them and carries the patient on.
 *
 * Never: change a saved note. A wrong one is voided with a reason and
 * written again, so the record shows what was corrected.
 *
 * Its pieces are in consultation/ (request 363, 2026-12-23).
 */
'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import Line from './Line'
import Section, { EmptyLine } from './Section'
import styles from './record.module.css'
import lineStyles from './lines.module.css'
import chartStyles from './chart.module.css'
import consultStyles from './consultation/consultation.module.css'
import SendToRoom from '../../_parts/SendToRoom'
import LabRequestForm from '@/components/orders/LabRequestForm'
import PrescribeForm from '@/components/orders/PrescribeForm'
import SearchSelect from '@/components/options/SearchSelect'
import { medicineWords } from '@/lib/medicines/medicines'
import { addPhrase, NOTE_PARTS, PHRASES } from '@/lib/record/phrases'
import { addLine, stillCorrectable, when } from '@/lib/record/record'
import { useDraft } from '@/lib/drafts/drafts'
import DraftBack from '@/components/drafts/DraftBack'
import {
  type Props,
  type NewMedicine,
  openVisitOf,
  comeBackWords,
  voidedOf,
} from './consultation/shared'
import { OrderBox } from './consultation/OrderBox'
import { MedicinesForChart } from './consultation/MedicinesForChart'
import { ComeBack } from './consultation/ComeBack'

// ===== 2. The notes, and Write a consultation =====
export default function ConsultationsSection({
  client,
  staffId,
  patientId,
  patientName,
  record,
  reload,
  canWrite,
  fullPage = false,
  me = '',
  canPrescribe = false,
  canRequestLab = false,
}: Props) {
  const empty = { title: '', complaint: '', findings: '', assessment: '', plan: '', comeBack: '' }
  // On the full page the note is open to write at once.
  const [adding, setAdding] = useState(fullPage && canWrite)
  // Seen by: the person signed in, with their room (request 225); never
  // picked by hand. The database records them as the signer too.
  const seenBy = me
  const [parts, setParts] = useState<Record<string, string>>(empty)
  const [medicines, setMedicines] = useState<NewMedicine[]>([])
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // What the green box says after Save.
  const [savedWords, setSavedWords] = useState('Consultation saved.')
  // After saving: offer Send to the nurses.
  const [saved, setSaved] = useState(false)
  const [sending, setSending] = useState(false)
  const [visit, setVisit] = useState<{ id: number; room: string } | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)

  // ===== 2b. The unsaved draft (request 227j) =====
  // Leaving without saving keeps what was typed for 30 minutes, scrambled
  // on this device. Coming back puts it back; Save and Cancel clear it.
  const draft = useDraft({
    staffId,
    name: canWrite ? `consult-${patientId}` : null,
    value: { parts, medicines },
    isEmpty: (typed) =>
      Object.values(typed.parts).every((words) => !words.trim()) && typed.medicines.length === 0,
    restore: (typed) => {
      setParts({ ...empty, ...typed.parts })
      setMedicines(typed.medicines ?? [])
      setAdding(true)
    },
  })

  useEffect(() => {
    if (!sending) return
    openVisitOf(client, patientId).then(setVisit)
  }, [sending, client, patientId])

  async function save() {
    const values: Record<string, string | null> = {}
    for (const part of NOTE_PARTS) values[part.key] = parts[part.key].trim() || null
    // A note, medicines, or both (Anthony, 2026-11-17, request 220c: a
    // medicine does not need a note, as in Bahmni and Epic).
    const noNote = Object.values(values).every((v) => v === null)
    if (noNote && medicines.length === 0) {
      setProblem('Write the note, or add a medicine.')
      return
    }
    if (medicines.some((m) => m.name.trim().length < 2)) {
      setProblem('Choose each medicine, or remove the empty line.')
      return
    }
    setBusy(true)
    setProblem(null)
    if (!noNote) {
      const result = await addLine(client, 'consultation_notes', {
        patient_id: patientId,
        title: parts.title.trim() || null,
        ...values,
        come_back_on: parts.comeBack || null,
        written_by: staffId,
      })
      if (result) {
        setBusy(false)
        setProblem(result)
        return
      }
    }
    // The medicines, one by one. One that fails stays on the form.
    const left: NewMedicine[] = []
    for (const medicine of medicines) {
      const failed = await addLine(client, 'patient_medications', {
        patient_id: patientId,
        medicine: medicineWords(medicine.name.trim(), medicine.strength.trim()),
        dose: medicine.dose.trim() || null,
        route: medicine.route.trim() || null,
        how_often: medicine.howOften.trim() || null,
        added_by: staffId,
      })
      if (failed) left.push(medicine)
    }
    setBusy(false)
    reload()
    if (left.length) {
      // The note (if any) is saved; only these medicines are not. Save again
      // adds just them, because the note boxes are now empty.
      setParts(empty)
      setMedicines(left)
      setProblem(
        noNote
          ? 'These medicines were not added. Check the internet and try again.'
          : 'The note is saved. These medicines were not added; tap Save again.',
      )
      return
    }
    setAdding(false)
    setParts(empty)
    setMedicines([])
    draft.clear()
    setSavedWords(noNote ? 'Medicines added to the chart.' : 'Consultation saved.')
    setSaved(true)
    setSentTo(null)
  }

  const count = record.consultations.filter((c) => !c.voided_at).length

  const body = (
    <>
      {/* ===== 3. Write a consultation ===== */}
      {adding ? (
        <div className={styles.form}>
          {draft.restoredAt ? (
            <DraftBack
              savedAt={draft.restoredAt}
              what="consultation note"
              onContinue={draft.keep}
              onDiscard={() => {
                setParts(empty)
                setMedicines([])
                draft.clear()
              }}
            />
          ) : null}
          <div className={lineStyles.field}>
            <label htmlFor="consult-title">Title (optional)</label>
            <input
              id="consult-title"
              className={lineStyles.input}
              maxLength={120}
              placeholder="e.g. Review of fever"
              value={parts.title}
              onChange={(e) => setParts({ ...parts, title: e.target.value })}
            />
          </div>
          {/* Seen by: the person signed in, with their room, always
              (request 225: "the system is supposed to know which consultant
              is logged in, their name, and which room"). */}
          {fullPage && seenBy ? (
            <p className={consultStyles.seenBy}>
              Seen by <b>{seenBy}</b>
            </p>
          ) : null}
          {NOTE_PARTS.map((part) => (
            <div
              className={`${lineStyles.field} ${fullPage ? lineStyles.sheetRow : ''}`}
              key={part.key}
            >
              <label htmlFor={`consult-${part.key}`}>{part.label}</label>
              <textarea
                id={`consult-${part.key}`}
                className={lineStyles.input}
                placeholder={part.hint}
                maxLength={4000}
                value={parts[part.key]}
                onChange={(e) => setParts({ ...parts, [part.key]: e.target.value })}
              />
              {/* Common words in a drop down with a search (request 220d):
                  choosing one adds it to the box, and the box stays open
                  for typing. */}
              <SearchSelect
                id={`consult-words-${part.key}`}
                value=""
                placeholder="Or pick a common word"
                options={PHRASES[part.key].map((phrase) => ({ value: phrase, label: phrase }))}
                searchFrom={0}
                onChange={(phrase) =>
                  setParts({ ...parts, [part.key]: addPhrase(parts[part.key], phrase) })
                }
                // A word that is not in the list: typed in the search and
                // added the same way (request 221e).
                onOther={(typed) => {
                  if (typed) setParts({ ...parts, [part.key]: addPhrase(parts[part.key], typed) })
                  else document.getElementById(`consult-${part.key}`)?.focus()
                }}
              />
            </div>
          ))}

          {/* ===== 3b. Comes back (request 317) =====
              Pick a common gap, or a date. Tap the chosen one again to clear. */}
          <ComeBack fullPage={fullPage} parts={parts} setParts={setParts} />

          {/* ===== 4. Medicines for the chart, in their own box ===== */}
          <MedicinesForChart
            setMedicines={setMedicines}
            medicines={medicines}
            client={client}
            staffId={staffId}
          />

          {/* ===== 4a. Prescription and Request lab, sent on their own
              (request 227d): the same forms as the buttons at the top of
              the record. Sending one never touches the note above. ===== */}
          {canPrescribe ? (
            <OrderBox
              title="Prescription"
              explain="Sent on its own to the Front Desk for payment and to the Pharmacy. The note above stays as it is."
              openLabel="Write a prescription"
              render={(close) => (
                <PrescribeForm
                  client={client}
                  staffId={staffId}
                  patient={{ id: patientId, full_name: patientName }}
                  inConsultation
                  onClose={close}
                />
              )}
            />
          ) : null}
          {canRequestLab ? (
            <OrderBox
              title="Request lab"
              explain="Sent on its own to the Front Desk for payment and to the Lab. The note above stays as it is."
              openLabel="Request a lab test"
              render={(close) => (
                <LabRequestForm
                  client={client}
                  staffId={staffId}
                  patient={{ id: patientId, full_name: patientName }}
                  inConsultation
                  onClose={close}
                />
              )}
            />
          ) : null}

          {/* ===== 4b. Save and Cancel, apart from everything else, on the
              right, and always in view on the full page (request 225). ===== */}
          <div
            className={`${consultStyles.formFoot} ${fullPage ? consultStyles.formFootStick : ''}`}
          >
            {problem ? <p className={styles.error}>{problem}</p> : <span />}
            <div className={consultStyles.formButtons}>
              {fullPage ? (
                <Link
                  className={lineStyles.small}
                  href={`/patients/record/?p=${patientId}`}
                  onClick={() => draft.clear()}
                >
                  Cancel
                </Link>
              ) : (
                <button
                  className={lineStyles.small}
                  disabled={busy}
                  onClick={() => {
                    setAdding(false)
                    setParts(empty)
                    setMedicines([])
                    setProblem(null)
                    draft.clear()
                  }}
                >
                  Cancel
                </button>
              )}
              <button
                className={`${lineStyles.small} ${lineStyles.primary} ${lineStyles.bigSave}`}
                disabled={busy}
                onClick={save}
              >
                {busy ? 'Saving…' : 'Save consultation'}
              </button>
            </div>
          </div>
        </div>
      ) : canWrite ? (
        <div className={styles.actions}>
          {fullPage ? (
            <button
              className={`${lineStyles.small} ${lineStyles.primary}`}
              onClick={() => {
                setSaved(false)
                setAdding(true)
              }}
            >
              + Write another consultation
            </button>
          ) : (
            // The note opens on its own full page (request 224).
            <Link
              className={`${lineStyles.small} ${lineStyles.primary}`}
              href={`/patients/record/consult/?p=${patientId}`}
            >
              + Write a consultation
            </Link>
          )}
        </div>
      ) : null}

      {/* ===== 5. Saved: Send to the nurses ===== */}
      {saved && canWrite ? (
        sending ? (
          <SendToRoom
            client={client}
            staffId={staffId}
            patientId={patientId}
            patientName={patientName}
            openVisit={visit}
            kinds={['nursing', 'matron']}
            onSent={(room) => {
              setSending(false)
              setSaved(false)
              setSentTo(room)
            }}
            onCancel={() => setSending(false)}
          />
        ) : (
          <div className={chartStyles.saveDone}>
            <b>{savedWords}</b>
            <div className={styles.actions}>
              <button
                className={`${lineStyles.small} ${lineStyles.primary}`}
                onClick={() => setSending(true)}
              >
                Send to the nurses
              </button>
              {/* Tests from the same place as the note (request 219c, number 5). */}
              <Link className={lineStyles.small} href={`/lab/request/?p=${patientId}`}>
                Request lab
              </Link>
              {fullPage ? (
                <Link className={lineStyles.small} href={`/patients/record/?p=${patientId}`}>
                  Back to the record
                </Link>
              ) : (
                <button className={lineStyles.small} onClick={() => setSaved(false)}>
                  Not now
                </button>
              )}
            </div>
          </div>
        )
      ) : null}
      {sentTo ? (
        <p className={styles.muted}>
          Sent to {sentTo}. The nurses there see the treatment plan at the top of the record.
        </p>
      ) : null}

      {/* ===== 6. The notes written, newest first ===== */}
      {record.consultations.length === 0 ? <EmptyLine text="No consultations yet." /> : null}
      {record.consultations.map((line) => (
        <Line
          key={line.id}
          what={
            <b>
              {line.title ? `${line.title} · ` : ''}
              {when(line.created_at)}
            </b>
          }
          meta={
            line.signer && line.author && line.signer.full_name !== line.author.full_name
              ? `Seen by ${line.signer.full_name} · typed by ${line.author.full_name}`
              : `Written by ${line.signer?.full_name ?? line.author?.full_name ?? 'staff'}`
          }
          voided={voidedOf(line)}
          // Only the consultant who wrote or signed a note voids or corrects
          // it; the others read it (request 229, the database checks too).
          voidable={
            canWrite && (line.written_by === staffId || line.signed_by === staffId)
              ? {
                  client,
                  table: 'consultation_notes',
                  id: line.id,
                  staffId,
                  onDone: reload,
                  // Correct: the same words, ready to fix, for 15 minutes
                  // after writing (request 227j); after that only Void.
                  onCorrect: !stillCorrectable(line.created_at)
                    ? undefined
                    : () => {
                        setParts({
                          title: line.title ?? '',
                          complaint: line.complaint ?? '',
                          findings: line.findings ?? '',
                          assessment: line.assessment ?? '',
                          plan: line.plan ?? '',
                          comeBack: line.come_back_on ?? '',
                        })
                        setMedicines([])
                        setSaved(false)
                        setAdding(true)
                        window.scrollTo({ top: 0, behavior: 'smooth' })
                      },
                }
              : undefined
          }
        >
          <dl className={lineStyles.consult}>
            {NOTE_PARTS.filter((part) => line[part.key]).map((part) => (
              <div key={part.key}>
                <dt>{part.label}</dt>
                <dd className={lineStyles.note}>{line[part.key]}</dd>
              </div>
            ))}
            {line.come_back_on ? (
              <div>
                <dt>Comes back</dt>
                <dd>{comeBackWords(line.come_back_on)}</dd>
              </div>
            ) : null}
          </dl>
        </Line>
      ))}
    </>
  )
  return fullPage ? (
    <div className={consultStyles.fullNote}>{body}</div>
  ) : (
    <Section title="Consultation notes" count={count} open={canWrite}>
      {body}
    </Section>
  )
}
