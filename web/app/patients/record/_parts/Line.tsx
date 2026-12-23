/*
 * record/_parts/Line.tsx: one line of the record, the same shape in every
 * section: what it is (left), its status (right), who and when (under),
 * then its buttons. A voided line stays, greyed and crossed out, with who
 * voided it and why.
 *
 * Correct (request 227j, 2026-11-18): voids the line with the reason and
 * opens the section's form with the same words, so a mistake is fixed in
 * one step and the first version stays on the record, crossed out.
 *
 * Never: remove a voided line from view. Seeing what was corrected, and by
 * whom, is part of the record.
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import ReasonForm from './ReasonForm'
import styles from './record.module.css'
import lineStyles from './lines.module.css'
import { VOID_REASONS, voidItem, type VoidableTable } from '@/lib/record/record'

type LineProps = {
  what: React.ReactNode
  status?: React.ReactNode
  meta: string
  voided: { reason: string | null; by: string | null } | null
  // Pass these to show a Void button on the line.
  voidable?: {
    client: SupabaseClient
    table: VoidableTable
    id: number
    staffId: string
    onDone: () => void
    // Correct (request 227j): the line is voided with the reason, and the
    // section's form opens with the same words filled in, to fix and save.
    onCorrect?: () => void
  }
  actions?: React.ReactNode
  // Shown under the line in place of its buttons, e.g. the Give dose form.
  form?: React.ReactNode
  children?: React.ReactNode
}

export default function Line({
  what,
  status,
  meta,
  voided,
  voidable,
  actions,
  form,
  children,
}: LineProps) {
  const [voiding, setVoiding] = useState(false)
  const [correcting, setCorrecting] = useState(false)

  return (
    <div className={`${lineStyles.line} ${voided ? lineStyles.voided : ''}`}>
      <div className={lineStyles.lineTop}>
        <div className={lineStyles.what}>{what}</div>
        {voided ? <span className={`${lineStyles.pill} ${lineStyles.grey}`}>Voided</span> : status}
      </div>
      {children}
      <span className={lineStyles.lineMeta}>{meta}</span>
      {voided ? (
        <span className={lineStyles.lineMeta}>
          Voided{voided.by ? ` by ${voided.by}` : ''}: {voided.reason}
        </span>
      ) : null}
      {!voided && form ? form : null}
      {!voided && !form && correcting && voidable?.onCorrect ? (
        <ReasonForm
          question="What was wrong? This one is voided, and a filled in copy opens to fix and save."
          choices={VOID_REASONS.filter((reason) => reason !== 'Wrong patient')}
          confirmLabel="Void and correct"
          onCancel={() => setCorrecting(false)}
          onConfirm={async (reason) => {
            const problem = await voidItem(
              voidable.client,
              voidable.table,
              voidable.id,
              reason,
              voidable.staffId,
            )
            if (!problem) {
              setCorrecting(false)
              voidable.onCorrect?.()
              voidable.onDone()
            }
            return problem
          }}
        />
      ) : null}
      {!voided && !form && voiding && voidable ? (
        <ReasonForm
          question="Why void this?"
          choices={VOID_REASONS}
          confirmLabel="Void"
          onCancel={() => setVoiding(false)}
          onConfirm={async (reason) => {
            const problem = await voidItem(
              voidable.client,
              voidable.table,
              voidable.id,
              reason,
              voidable.staffId,
            )
            if (!problem) {
              setVoiding(false)
              voidable.onDone()
            }
            return problem
          }}
        />
      ) : null}
      {!voided && !form && !voiding && !correcting && (actions || voidable) ? (
        <div className={styles.actions}>
          {actions}
          {voidable?.onCorrect ? (
            <button
              className={`${lineStyles.small} ${lineStyles.link}`}
              onClick={() => setCorrecting(true)}
            >
              Correct
            </button>
          ) : null}
          {voidable ? (
            <button
              className={`${lineStyles.small} ${lineStyles.link}`}
              onClick={() => setVoiding(true)}
            >
              Void
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
