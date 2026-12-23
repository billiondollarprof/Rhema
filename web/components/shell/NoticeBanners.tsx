/*
 * components/shell/NoticeBanners.tsx: new notifications, at the top of the
 * screen, each with an X (request 365, Anthony, 2026-12-23).
 *
 * Tapped, it opens the thing's own place. The X closes the banner only; the
 * red counter stays until the thing is done.
 *
 * It floats over the page, so nothing moves under a finger. Two at a time, the
 * newest first, so the page stays readable.
 *
 * Never: name a patient here. It shows on every screen.
 */
'use client'

import Link from 'next/link'
import { useSyncExternalStore } from 'react'
import Icon from './Icon'
import styles from './NoticeBanners.module.css'
import { bannersNow, closeBanner, onBanners, type Banner } from '@/lib/notifications/banners'

const NONE: Banner[] = []

export default function NoticeBanners() {
  const banners = useSyncExternalStore(onBanners, bannersNow, () => NONE)
  if (banners.length === 0) return null
  const more = banners.length - 2
  return (
    <div className={styles.stack} role="status">
      {banners.slice(0, 2).map((banner) => (
        <div key={banner.key} className={styles.banner}>
          <Link href={banner.href} onClick={() => closeBanner(banner.key)}>
            <Icon name="bell" size={18} />
            <span>{banner.words}</span>
          </Link>
          <button type="button" aria-label="Close" onClick={() => closeBanner(banner.key)}>
            ×
          </button>
        </div>
      ))}
      {more > 0 ? (
        <Link className={styles.more} href="/notifications/">
          {more} more in Notifications
        </Link>
      ) : null}
    </div>
  )
}
