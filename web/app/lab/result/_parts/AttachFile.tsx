/*
 * A photo or a file kept with a result.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: keep a file on the device.
 */
'use client'

import { useState } from 'react'
import styles from '../../_parts/lab.module.css'
import resultStyles from '../../_parts/results.module.css'
import { prepareFile, sizeWords, type ReadyFile } from '@/lib/lab/files'

// ===== 4. Attach a photo or PDF to one test =====
// The photo is shrunk straight away, so the size shown is what will be sent.
export function AttachFile({
  label,
  file,
  onChange,
}: {
  label: string
  file: ReadyFile | undefined
  onChange: (file: ReadyFile | undefined) => void
}) {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  async function chosen(picked: File | undefined) {
    if (!picked) return
    setBusy(true)
    setProblem(null)
    const ready = await prepareFile(picked)
    setBusy(false)
    if (typeof ready === 'string') setProblem(ready)
    else onChange(ready)
  }

  if (file) {
    return (
      <div className={resultStyles.attached}>
        <span>
          Attached: {file.name} · {sizeWords(file.size)}
        </span>
        <button className={styles.button} onClick={() => onChange(undefined)}>
          Remove
        </button>
      </div>
    )
  }
  return (
    <>
      <label className={resultStyles.attach}>
        {busy ? 'Preparing…' : 'Attach photo or PDF'}
        <input
          type="file"
          accept="image/*,application/pdf"
          aria-label={`Attach a photo or PDF for ${label}`}
          disabled={busy}
          onChange={(event) => {
            void chosen(event.target.files?.[0])
            event.target.value = ''
          }}
        />
      </label>
      {problem ? <p className={styles.error}>{problem}</p> : null}
    </>
  )
}
