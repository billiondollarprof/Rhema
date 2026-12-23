/*
 * The frame every sign in step sits in, and the agreement line under it.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: hold any sign in logic.
 */
'use client'

import Link from 'next/link'
import Logo from '@/components/brand/Logo'
import SignInPhotos from '@/components/auth/SignInPhotos'
import styles from '@/components/auth/Auth.module.css'
import { BRAND } from '@/lib/brand/brand'

// ===== 4. First PIN: choose it, then type it again =====
// The first time, the person also ticks that they agree to the Terms of
// Use and the Privacy Policy (request 156, 2026-11-08). The tick is saved
// in the database (agree_to_terms) before the PIN, with the version of the
// words. Somebody who already agreed to these words (for example after 5
// wrong PINs) is not asked again.
export type Agreement = 'checking' | 'needed' | 'done'

// ===== The card and its background, shared by every step =====
// The background is the photo slideshow under a blue wash (request 110).
export function Shell({
  title,
  lead,
  children,
}: {
  title: string
  lead: string
  children: React.ReactNode
}) {
  return (
    <main className={styles.page}>
      <SignInPhotos />
      {/* data-robot-cover: the "One quick check" card covers this box
          (request 301, lib/auth/robot-check.ts). */}
      <section className={`${styles.card} ${styles.overPhotos}`} data-robot-cover>
        <Logo size={72} className={styles.logo} />
        {/* A pitched hospital's mark is only its letters, so its name shows
            under them (Anthony, 2026-11-24: "something is off"). Rhema's
            logo already carries the name. */}
        {BRAND.initials ? <p className={styles.brandName}>{BRAND.name}</p> : null}
        <h2>{title}</h2>
        {lead ? <p className={styles.lead}>{lead}</p> : null}
        {children}
      </section>
      {/* Request 156 (2026-11-08): the two documents, open without signing
          in. Top left on a phone, bottom left on a computer, so the
          developer line keeps the bottom middle. */}
      <nav className={styles.legalLinks} aria-label="Privacy and terms">
        <Link href="/privacy/">Privacy Policy</Link>
        <Link href="/terms/">Terms of Use</Link>
      </nav>
      <p className={styles.credit}>Developed by StellaXafe Technologies Limited</p>
    </main>
  )
}
