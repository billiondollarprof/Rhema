/*
 * app/patients/_parts/EditCountWindow.tsx: the window that asks before a
 * patient's name, date of birth or sex is changed: "Edit 1 of 2", "Edit 2 of 2".
 *
 * Why: Anthony, 2026-12-27 (request 373): "Are you sure that you are about to
 * edit this information for the first time... one of two edits... for the
 * second time, you show it two of two edits [with] red line showing this is
 * the last time you are permitted to edit this name."
 *
 * It shows only the lines that change: how each was, and how it will be.
 *
 * Never: save anything itself, or open for a change that is not an edit.
 */
'use client'

import FloatingWindow from '@/components/confirm/FloatingWindow'
import windowStyles from '@/components/confirm/FloatingWindow.module.css'
import ChangedLines from './ChangedLines'
import styles from './log.module.css'
import { changedKeys, changedLines, EDITS_ALLOWED, type Major } from '@/lib/patients/edits'

export default function EditCountWindow({
  editNo,
  before,
  after,
  onClose,
  onYes,
}: {
  editNo: number
  before: Major
  after: Major
  onClose: () => void
  onYes: () => void
}) {
  const last = editNo >= EDITS_ALLOWED
  const pick = (from: Major) =>
    Object.fromEntries(changedKeys(before, after).map((key) => [key, from[key]]))
  return (
    <FloatingWindow
      title={`Edit ${editNo} of ${EDITS_ALLOWED}`}
      why="Are you sure you want to change this patient’s details?"
      onClose={onClose}
    >
      <ChangedLines lines={changedLines(pick(before), pick(after))} />
      {last ? (
        <p className={styles.last} role="alert">
          This is the last time you can edit these details.
        </p>
      ) : null}
      <div className={windowStyles.buttons}>
        <button type="button" className={windowStyles.button} onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className={`${windowStyles.button} ${last ? windowStyles.danger : windowStyles.primary}`}
          onClick={onYes}
        >
          Yes, change it
        </button>
      </div>
    </FloatingWindow>
  )
}
