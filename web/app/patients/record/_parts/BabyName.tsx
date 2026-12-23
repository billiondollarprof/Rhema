/*
 * record/_parts/BabyName.tsx: "Add name" on a baby's file (request 335,
 * 2026-12-16).
 *
 * Why: Anthony's design. Baby born saves each baby as "Baby of <mother>".
 * "Add the baby's name. You are adding. You are not giving it." The family
 * name comes filled in with the mother's surname, with a small line above
 * it so whoever fills it asks the mother: "is this the correct family
 * name?" Saving renames the file, and the database makes the family (marked
 * antenatal) with the mother and her babies, only now.
 *
 * Sections in this file:
 *   1. AddNameCard: the line and the button, only on a baby waiting for a name.
 *   2. AddNameWindow: the baby's name, the family name, Save name.
 *
 * Never: show the button on any other file (the database decides, through
 * baby_name_start), or save without both names.
 */
'use client'

import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import FloatingWindow from '@/components/confirm/FloatingWindow'
import windowStyles from '@/components/confirm/FloatingWindow.module.css'
import { addBabyName, loadBabyNameStart, type BabyNameStart } from '@/lib/record/births'
import styles from './record.module.css'
import consultStyles from './consultation/consultation.module.css'
import buttons from '../../_parts/patients.module.css'

// ===== 1. The card on the baby's file =====
export function AddNameCard({
  client,
  patientId,
  onNamed,
}: {
  client: SupabaseClient
  patientId: number
  // The new name, so the page shows it at once.
  onNamed: (fullName: string) => void
}) {
  const [start, setStart] = useState<BabyNameStart | null>(null)
  const [open, setOpen] = useState(false)

  // Ask the database whether this file is a baby waiting for a name.
  useEffect(() => {
    let live = true
    loadBabyNameStart(client, patientId).then((found) => {
      if (live) setStart(found)
    })
    return () => {
      live = false
    }
  }, [client, patientId])

  if (!start) return null
  return (
    <div className={`${styles.banner} ${styles.bannerAmber}`} role="status">
      <span>This baby&apos;s name is not added yet.</span>{' '}
      <button type="button" className={buttons.button} onClick={() => setOpen(true)}>
        Add name
      </button>
      {open ? (
        <AddNameWindow
          client={client}
          patientId={patientId}
          start={start}
          onClose={() => setOpen(false)}
          onDone={(fullName) => {
            setOpen(false)
            setStart(null)
            onNamed(fullName)
          }}
        />
      ) : null}
    </div>
  )
}

// ===== 2. The window =====
function AddNameWindow({
  client,
  patientId,
  start,
  onClose,
  onDone,
}: {
  client: SupabaseClient
  patientId: number
  start: BabyNameStart
  onClose: () => void
  onDone: (fullName: string) => void
}) {
  const [name, setName] = useState('')
  const [family, setFamily] = useState(start.family_name)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const ready = name.trim().length > 0 && family.trim().length > 1

  async function save() {
    setBusy(true)
    setProblem(null)
    const answer = await addBabyName(client, patientId, name, family)
    setBusy(false)
    if (answer) setProblem(answer)
    else onDone(`${name.trim().replace(/\s+/g, ' ')} ${family.trim().replace(/\s+/g, ' ')}`)
  }

  return (
    <FloatingWindow
      title="Add name"
      why={`The baby of ${start.mother_name}. The file then shows the baby's own name, and the baby and the mother share one family card.`}
      onClose={() => (busy ? undefined : onClose())}
    >
      <label className={consultStyles.windowLabel} htmlFor="baby-name">
        Baby&apos;s name
      </label>
      <input
        id="baby-name"
        className={windowStyles.input}
        autoFocus
        maxLength={80}
        placeholder="e.g. Chidera"
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <label className={consultStyles.windowLabel} htmlFor="family-name">
        Family name
      </label>
      <p className={consultStyles.windowHint}>Is this the correct family name? Ask the mother.</p>
      <input
        id="family-name"
        className={windowStyles.input}
        maxLength={60}
        value={family}
        onChange={(event) => setFamily(event.target.value)}
      />
      {problem ? <p className={windowStyles.problem}>{problem}</p> : null}
      <div className={windowStyles.buttons}>
        <button type="button" className={windowStyles.button} disabled={busy} onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className={`${windowStyles.button} ${windowStyles.primary}`}
          disabled={busy || !ready}
          onClick={() => void save()}
        >
          {busy ? 'Saving…' : 'Save name'}
        </button>
      </div>
    </FloatingWindow>
  )
}
