/*
 * website/_parts/Videos.tsx: the video links on the website (request 340).
 *
 * Why: Anthony, 2026-12-16: the matron posts a video on TikTok (or YouTube,
 * Instagram), then puts its link here, and it plays on the website, in
 * Testimonials or in Life at the hospital.
 *
 * Never: add a video without the tick for the person's written permission
 * (Nigeria Data Protection Act 2023). The database refuses it too.
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import styles from '../website.module.css'
import RemoveWindow from './RemoveWindow'
import {
  addLink,
  linkProblem,
  removeItem,
  SECTION_WORDS,
  type Link,
  type Section,
} from '@/lib/website/website'

const SECTIONS: Section[] = ['testimonials', 'life']

export default function Videos({
  client,
  links,
  onChanged,
}: {
  client: SupabaseClient
  links: Link[]
  onChanged: () => void
}) {
  const [section, setSection] = useState<Section>('testimonials')
  const [link, setLink] = useState('')
  const [title, setTitle] = useState('')
  const [permission, setPermission] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const [removing, setRemoving] = useState<Link | null>(null)

  // ===== 1. Add a video =====
  async function add() {
    setSaved(null)
    const wrong = linkProblem(link)
    if (wrong) {
      setProblem(wrong)
      return
    }
    if (!permission) {
      setProblem('Tick that you have the person’s written permission.')
      return
    }
    setBusy(true)
    setProblem(null)
    const answer = await addLink(client, section, link, title, permission)
    setBusy(false)
    if (answer) {
      setProblem(answer)
      return
    }
    setLink('')
    setTitle('')
    setPermission(false)
    setSaved(`Added to ${SECTION_WORDS[section]}. It is on the website now.`)
    onChanged()
  }

  // ===== 2. The form, then what is on the website =====
  return (
    <section className={styles.group} aria-label="Videos">
      <h3>Videos</h3>
      <div className={styles.form}>
        <span className={styles.label}>Where on the website</span>
        <div className={styles.pick}>
          {SECTIONS.map((one) => (
            <button
              key={one}
              type="button"
              className={styles.chip}
              aria-pressed={section === one}
              onClick={() => setSection(one)}
            >
              {SECTION_WORDS[one]}
            </button>
          ))}
        </div>
        <label className={styles.label} htmlFor="video-link">
          Link to the video
        </label>
        <input
          id="video-link"
          className={styles.input}
          inputMode="url"
          maxLength={500}
          placeholder="Paste the link from TikTok, YouTube or Instagram"
          value={link}
          onChange={(event) => setLink(event.target.value)}
        />
        <label className={styles.label} htmlFor="video-title">
          A few words under it (if you like)
        </label>
        <input
          id="video-title"
          className={styles.input}
          maxLength={120}
          placeholder="e.g. A mother thanks the maternity team"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
        <label className={styles.tick}>
          <input
            type="checkbox"
            checked={permission}
            onChange={(event) => setPermission(event.target.checked)}
          />
          Everybody who can be seen or heard in this video gave written permission for the website.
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
      {SECTIONS.map((one) => {
        const here = links.filter((item) => item.section === one)
        return (
          <div key={one} className={styles.form}>
            <span className={styles.label}>{SECTION_WORDS[one]}</span>
            {here.length === 0 ? (
              <p className={styles.empty}>No videos here yet.</p>
            ) : (
              <ul className={styles.list}>
                {here.map((item) => (
                  <li key={item.id} className={styles.item}>
                    <div className={styles.itemText}>
                      <b>{item.title ?? 'Video'}</b>
                      <span>{item.link}</span>
                    </div>
                    <button
                      type="button"
                      className={styles.button}
                      onClick={() => setRemoving(item)}
                    >
                      Take off
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )
      })}
      {removing ? (
        <RemoveWindow
          what={removing.title ?? 'This video'}
          onClose={() => setRemoving(null)}
          onRemove={async () => {
            const answer = await removeItem(client, 'link', removing.id)
            if (!answer) onChanged()
            return answer
          }}
        />
      ) : null}
    </section>
  )
}
