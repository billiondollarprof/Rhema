/*
 * website/_parts/WrittenWords.tsx: the written testimonials on the website
 * (request 228, run from the app by request 340).
 *
 * Why: a patient's kind words, shown under the videos, with the name they
 * agreed to (for example "Mrs A. O.").
 *
 * Never: add words without the tick for the person's written permission.
 * The database refuses it too.
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import styles from '../website.module.css'
import RemoveWindow from './RemoveWindow'
import { addWords, removeItem, type Words } from '@/lib/website/website'

export default function WrittenWords({
  client,
  words,
  onChanged,
}: {
  client: SupabaseClient
  words: Words[]
  onChanged: () => void
}) {
  const [name, setName] = useState('')
  const [said, setSaid] = useState('')
  const [permission, setPermission] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const [removing, setRemoving] = useState<Words | null>(null)

  // ===== 1. Add the words =====
  async function add() {
    setSaved(null)
    if (name.trim().length < 2) {
      setProblem('Type the name to show, as the person agreed.')
      return
    }
    if (said.trim().length < 5) {
      setProblem('Type what the person said.')
      return
    }
    if (!permission) {
      setProblem('Tick that you have the person’s written permission.')
      return
    }
    setBusy(true)
    setProblem(null)
    const answer = await addWords(client, name, said, permission)
    setBusy(false)
    if (answer) {
      setProblem(answer)
      return
    }
    setName('')
    setSaid('')
    setPermission(false)
    setSaved('Added. It is on the website now.')
    onChanged()
  }

  // ===== 2. The form, then what is on the website =====
  return (
    <section className={styles.group} aria-label="Written testimonials">
      <h3>Written testimonials</h3>
      <div className={styles.form}>
        <label className={styles.label} htmlFor="words-name">
          Name to show
        </label>
        <input
          id="words-name"
          className={styles.input}
          maxLength={80}
          placeholder="e.g. Mrs A. O."
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <label className={styles.label} htmlFor="words-said">
          What they said
        </label>
        <textarea
          id="words-said"
          className={styles.input}
          maxLength={600}
          value={said}
          onChange={(event) => setSaid(event.target.value)}
        />
        <label className={styles.tick}>
          <input
            type="checkbox"
            checked={permission}
            onChange={(event) => setPermission(event.target.checked)}
          />
          The person gave written permission to show these words and this name.
        </label>
        {problem ? <p className={styles.problem}>{problem}</p> : null}
        {saved ? <p className={styles.saved}>{saved}</p> : null}
        <div className={styles.actions}>
          <button
            type="button"
            className={`${styles.button} ${styles.primary}`}
            disabled={busy}
            onClick={() => void add()}
          >
            {busy ? 'Adding…' : 'Add to the website'}
          </button>
        </div>
      </div>
      {words.length === 0 ? (
        <p className={styles.empty}>No written testimonials yet.</p>
      ) : (
        <ul className={styles.list}>
          {words.map((item) => (
            <li key={item.id} className={styles.item}>
              <div className={styles.itemText}>
                <b>{item.shown_name}</b>
                <span>{item.words}</span>
              </div>
              <button type="button" className={styles.button} onClick={() => setRemoving(item)}>
                Take off
              </button>
            </li>
          ))}
        </ul>
      )}
      {removing ? (
        <RemoveWindow
          what={removing.shown_name}
          onClose={() => setRemoving(null)}
          onRemove={async () => {
            const answer = await removeItem(client, 'words', removing.id)
            if (!answer) onChanged()
            return answer
          }}
        />
      ) : null}
    </section>
  )
}
