/*
 * app/website/page.tsx: Website, the hospital website run from the app
 * (request 340).
 *
 * Why: Anthony, 2026-12-16 and 17: web.rhemamedical.app is connected to
 * the app through the Worker, so what the admin adds here shows on the
 * website at once. First: the posting platform button, the videos
 * (Testimonials, and Life at the hospital) and the written testimonials.
 * Next: the phone numbers, the address, the departments and the photos.
 *
 * Who: the admin only. Others are told so, and the database refuses them
 * anyway.
 *
 * Never: show a patient's record here. Only what people agreed, in
 * writing, to put on the website.
 */
'use client'

import { useCallback, useEffect, useState } from 'react'
import styles from './website.module.css'
import AppShell from '@/components/shell/AppShell'
import Icon from '@/components/shell/Icon'
import Platform from './_parts/Platform'
import Videos from './_parts/Videos'
import WrittenWords from './_parts/WrittenWords'
import { useRemembered } from '@/lib/cache/useRemembered'
import { useRightPage } from '@/lib/auth/routes'
import { useAuth } from '@/lib/auth/session'
import { WEBSITE_KEY, loadWebsite, type WebsiteItems } from '@/lib/website/website'

const WEBSITE = 'https://web.rhemamedical.app'

export default function WebsitePage() {
  const auth = useAuth()
  useRightPage(auth.status, '/website/')
  const { client, staff: me } = auth
  const isAdmin = Boolean(me?.can_admin)

  // ===== 1. What is on the website now =====
  const [items, setItems] = useRemembered<WebsiteItems | null>(me?.id, WEBSITE_KEY, null)
  const [failed, setFailed] = useState(false)
  const reload = useCallback(async () => {
    if (!client) return
    const found = await loadWebsite(client)
    if (found) setItems(found)
    setFailed(!found)
  }, [client, setItems])

  useEffect(() => {
    if (auth.status !== 'ready' || !isAdmin) return
    const timer = window.setTimeout(() => void reload(), 0)
    return () => window.clearTimeout(timer)
  }, [auth.status, isAdmin, reload])

  if (auth.status !== 'ready' || !client) return null

  // ===== 2. The screen =====
  return (
    <AppShell>
      <div className={styles.page}>
        <div className={styles.head}>
          <span className={styles.headIcon}>
            <Icon name="globe" size={22} />
          </span>
          <div>
            <h2>Website</h2>
            <p className={styles.muted}>What you add here shows on the hospital website at once.</p>
          </div>
        </div>
        <div className={styles.actions}>
          <a className={styles.button} href={WEBSITE} target="_blank" rel="noopener noreferrer">
            See the website
          </a>
        </div>
        {!isAdmin ? <p className={styles.muted}>Only an admin can open this page.</p> : null}
        {failed ? (
          <p className={styles.problem}>That did not load. Check the internet and try again.</p>
        ) : null}
        {items ? (
          <>
            <Platform client={client} saved={items.platform} onSaved={() => void reload()} />
            <Videos client={client} links={items.links} onChanged={() => void reload()} />
            <WrittenWords client={client} words={items.words} onChanged={() => void reload()} />
          </>
        ) : null}
      </div>
    </AppShell>
  )
}
