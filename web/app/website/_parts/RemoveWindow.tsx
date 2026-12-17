/*
 * website/_parts/RemoveWindow.tsx: "Take it off the website?" (request 340).
 *
 * Why: CLAUDE.md section 7, every "are you sure?" is a floating window.
 * Taking an item off hides it from the website at once.
 *
 * Never: delete. The item stays in the database with who removed it.
 */
'use client'

import { useState } from 'react'
import FloatingWindow from '@/components/confirm/FloatingWindow'
import windowStyles from '@/components/confirm/FloatingWindow.module.css'

export default function RemoveWindow({
  what,
  onRemove,
  onClose,
}: {
  // The item in a few words, e.g. the video's title.
  what: string
  // Answers null when it worked, or the words to show.
  onRemove: () => Promise<string | null>
  onClose: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  async function remove() {
    setBusy(true)
    setProblem(null)
    const answer = await onRemove()
    setBusy(false)
    if (answer) setProblem(answer)
    else onClose()
  }

  return (
    <FloatingWindow
      title="Take it off the website?"
      why={`"${what}" will no longer show on the website. You can add it again later.`}
      onClose={() => (busy ? undefined : onClose())}
    >
      {problem ? <p className={windowStyles.problem}>{problem}</p> : null}
      <div className={windowStyles.buttons}>
        <button type="button" className={windowStyles.button} disabled={busy} onClick={onClose}>
          Keep it
        </button>
        <button
          type="button"
          className={`${windowStyles.button} ${windowStyles.danger}`}
          disabled={busy}
          onClick={() => void remove()}
        >
          {busy ? 'Taking it off…' : 'Take it off'}
        </button>
      </div>
    </FloatingWindow>
  )
}
