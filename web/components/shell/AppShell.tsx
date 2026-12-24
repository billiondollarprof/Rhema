/*
 * components/shell/AppShell.tsx: the frame around every signed in screen.
 *
 * Why: the RHEMA demo's frame. A blue top bar with the hospital's logo, a
 * thin red line under it (request 114), the person's badge, Call attention
 * and the menu button; Lock screen, Notifications, the installation guide
 * and Sign out sit behind the menu (request 117, 2026-10-31). Under it,
 * the page menu: a bar along the bottom on a phone, a column down the left
 * on a wider screen.
 *
 * Menu items whose part of the app is not built yet show "Soon" and cannot
 * be pressed. Each one switches on when its module is built (set `ready`
 * in section 1).
 *
 * The frame also carries Call attention, because it must work on every
 * screen: the bell in the top bar opens the list, and the cards float in
 * over whatever screen is open (components/attention). And it carries the
 * install and alerts cards each device goes through once
 * (components/onboarding).
 *
 * A person with admin access also gets Admin in the menu (request 112).
 * Everybody else gets the shift (components/shifts, request 311): asked
 * when it ends, warned 30 minutes before, signed out after the hour of grace.
 *
 * Never: show patient data in the frame itself. It is on every screen.
 */
'use client'

import MaintenanceNotice from './MaintenanceNotice'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import Icon from './Icon'
import MainMenu from './MainMenu'
import NoticeBanners from './NoticeBanners'
import AttentionAlerts from '@/components/attention/AttentionAlerts'
import { newVersionWaiting, screenShown } from './AppFreshness'
import OutboxSender from '@/components/offline/OutboxSender'
import { loadNotices } from '@/lib/notifications/notifications'
import { hearNotices } from '@/lib/notifications/banners'
import { bubbleOf, seenKeys } from '@/lib/notifications/seen'
import { syncClock } from '@/lib/time/serverTime'
import { onChange, refreshHere } from '@/lib/live/changes'
import { playNoticeSound } from '@/lib/live/sound'
import { AttentionMenuContext } from '@/components/attention/AttentionContext'
import AttentionMenu from '@/components/attention/AttentionMenu'
import AgreementGate from '@/components/legal/AgreementGate'
import OnboardingGate from '@/components/onboarding/OnboardingGate'
import ShiftGate from '@/components/shifts/ShiftGate'
import { onTestingSite } from '@/lib/brand/site'
import PersonBadge from '@/components/auth/PersonBadge'
import Logo from '@/components/brand/Logo'
import styles from './AppShell.module.css'
import { roleLabel } from '@/lib/auth/roles'
import { useAuth } from '@/lib/auth/session'
import { warmUp } from '@/lib/warm/warm'
import { SCREENS_TO_FETCH } from './screens'

// ===== 1. The menu =====
const MENU = [
  { href: '/', icon: 'home', label: 'Home', ready: true },
  { href: '/patients/', icon: 'users', label: 'Patients', ready: true },
  { href: '/messages/', icon: 'msg', label: 'Messages', ready: true },
  // Next to Messages, so it is one tap away (Anthony, 2026-11-10).
  { href: '/notifications/', icon: 'bell', label: 'Notifications', ready: true },
]

// Only for a person with admin access (request 112). The database checks
// it again on every read and change.
const ADMIN_ITEM = { href: '/admin/', icon: 'shield', label: 'Admin', ready: true }

// Home is lit only on Home; any other item is lit on its own pages too
// (Patients stays lit on Register and Edit).
function isHere(path: string, href: string) {
  return href === '/' ? path === '/' : path.startsWith(href)
}

// Set once the person has moved between screens in this visit.
let movedInApp = false
let lastSeenPath = ''

// ===== The counts, kept between screens (request 224) =====
// When the last count ran, and what it found, so a new screen shows the
// bubbles at once and does not count again within 10 seconds.
let lastCountAt = 0
let lastBubbles = { total: 0, messages: 0 }

// ===== Every screen's code, fetched once while the app is idle =====
// The bottom menu's screens are fetched ahead by their links; these are the
// ones reached by buttons (request 224: "sometimes it appears as though the
// new page is loading"). Once per visit to the app.
// The list lives in screens.ts, where a test checks no screen is missed.
let screensFetched = false

// The last screen of the app shown in this window (read by /install/).
export const LAST_SCREEN = 'rhema-last-screen'

export default function AppShell({ children }: { children: React.ReactNode }) {
  const auth = useAuth()
  const path = usePathname()
  const [attentionOpen, setAttentionOpen] = useState(false)
  // The install and alerts cards wait until the agreement card is answered,
  // so only one card shows at a time (request 156).
  const [agreementDone, setAgreementDone] = useState(false)
  // The refresh button (request 157, back on his word, 2026-11-09: "that
  // refresh spinning wheel at the top bar will be needed"): it turns for a
  // moment, then the app loads again.
  const [refreshing, setRefreshing] = useState(false)
  // It no longer reloads the app (Anthony, 2026-11-09: "as if nothing
  // happened... updates will appear"): every screen fetches again in the
  // background, and the person's own details too. The arrow turns once.
  // When a newer version of the app is live, Refresh reloads the app
  // itself, so a screen stuck on the old version opens again (request 227e).
  function refreshApp() {
    if (refreshing || !client) return
    setRefreshing(true)
    void newVersionWaiting().then((newer) => {
      if (newer) window.location.reload()
    })
    refreshHere(client)
    void auth.refreshStaff()
    window.setTimeout(() => setRefreshing(false), 700)
  }
  // The back button (request 171b): back to the previous screen of the
  // app; when this screen was opened first (a link, a refresh), to Home.
  const router = useRouter()
  // The right time, from the internet, once per visit (request 225).
  useEffect(() => {
    void syncClock()
  }, [])
  // Remember this screen, so the installation guide's "Back to the app"
  // returns exactly here (request 227f). Kept for this window only.
  useEffect(() => {
    // Tell the stuck screen check that this screen has drawn (227e).
    screenShown(path)
    try {
      sessionStorage.setItem(LAST_SCREEN, path + window.location.search)
    } catch {
      // No storage: the guide goes back to Home instead.
    }
  }, [path])
  useEffect(() => {
    if (screensFetched) return
    screensFetched = true
    const fetchAll = () => SCREENS_TO_FETCH.forEach((screen) => router.prefetch(screen))
    const idle = (window as Window & { requestIdleCallback?: (go: () => void) => number })
      .requestIdleCallback
    if (idle) idle(fetchAll)
    else window.setTimeout(fetchAll, 2000)
  }, [router])
  // Messages and History load quietly a few seconds after the app opens,
  // in memory only, so they show at once (request 230b). Once per person.
  useEffect(() => {
    if (auth.client && auth.staff) warmUp(auth.client, auth.staff)
  }, [auth.client, auth.staff])
  // Remembered outside the component, because each screen may mount the
  // shell again: a flag kept inside it forgot every move and always went
  // Home (Anthony, 2026-11-10: "it always takes me straight to the home").
  useEffect(() => {
    if (lastSeenPath && lastSeenPath !== path) movedInApp = true
    lastSeenPath = path
  }, [path])
  function goBack() {
    if (movedInApp) router.back()
    else router.push('/')
  }
  const staff = auth.staff
  const client = auth.client
  // Everything waiting, checked every 30 seconds: the red bubble on the
  // menu button (all of it, request 132) and on Messages (messages only).
  const [unread, setUnread] = useState(() => lastBubbles.messages)
  const [waitingTotal, setWaitingTotal] = useState(() => lastBubbles.total)
  // The last counts, to hear when something new arrives.
  const lastCount = useRef<{ total: number; messages: number } | null>(null)
  // The screen now, read by the count without starting it again on every
  // move (request 224: each move used to fire about 12 requests).
  const pathNow = useRef(path)
  useEffect(() => {
    pathNow.current = path
  }, [path])
  useEffect(() => {
    if (!client || !staff) return
    let current = true
    let later: number | undefined
    // At most one count every 10 seconds, and none while the app is in the
    // background, so the counting never competes with a save on a weak
    // network. A change that arrives sooner is counted when the 10 seconds
    // are up.
    const check = () => {
      if (document.hidden) return
      const wait = lastCountAt + 10_000 - Date.now()
      if (wait > 0) {
        window.clearTimeout(later)
        later = window.setTimeout(check, wait)
        return
      }
      lastCountAt = Date.now()
      count()
    }
    const count = () =>
      void loadNotices(client, staff).then((notices) => {
        if (!current) return
        // Seen messages and notices stop counting (request 222).
        const seen = seenKeys(staff.id)
        const total = bubbleOf(notices, seen)
        const messages = bubbleOf(
          notices.filter((notice) => notice.key.startsWith('messages-')),
          seen,
        )
        // Each new thing gets a banner at the top (request 365).
        hearNotices(staff.id, notices, seen, pathNow.current)
        // Something new waiting: the notification sound (request 171d). Not
        // on the first count, and not for a message while Messages is open
        // (that screen plays its own pom).
        const before = lastCount.current
        if (before && total > before.total) {
          const onlyMessages = total - before.total === messages - before.messages
          if (!(onlyMessages && pathNow.current.startsWith('/messages'))) playNoticeSound()
        }
        lastCount.current = { total, messages }
        lastBubbles = { total, messages }
        setWaitingTotal(total)
        setUnread(messages)
      })
    const first = window.setTimeout(check, 1500)
    const timer = window.setInterval(check, 30_000)
    // A message sent anywhere: count again at once (request 157).
    const stopListening = onChange(client, 'messages', check)
    const stopRecords = onChange(client, 'records', check)
    // Something just seen on this device: count again at once.
    // Seen on this device: count at once, it costs nothing to wait for.
    const seenNow = () => {
      lastCountAt = 0
      check()
    }
    window.addEventListener('rhema-seen', seenNow)
    // Back to the app after a while: count then.
    document.addEventListener('visibilitychange', check)
    return () => {
      window.clearTimeout(later)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('rhema-seen', seenNow)
      stopListening()
      stopRecords()
      current = false
      window.clearTimeout(first)
      window.clearInterval(timer)
    }
  }, [client, staff])
  if (!staff || !client) return null

  const roleWords =
    roleLabel(staff.role) + (staff.can_admin && staff.role !== 'admin' ? ' · Admin' : '')

  return (
    <AttentionMenuContext.Provider value={{ open: attentionOpen, setOpen: setAttentionOpen }}>
      <div className={styles.app}>
        {/* ===== 2. Top bar ===== */}
        <header className={styles.top}>
          {/* On a desktop the logo sits above the menu down the left. */}
          <div className={styles.topBrand}>
            <Logo size={34} className={styles.topLogo} />
          </div>
          {/* On a desktop this part lines up with the page below it. */}
          <div className={styles.topInner}>
            {/* Back, on every screen but Home (request 171b), on phones too
                (request 240i). */}
            {path !== '/' ? (
              <button
                type="button"
                className={`${styles.topButton} ${styles.backButton}`}
                onClick={goBack}
                aria-label="Back"
                title="Back"
              >
                <Icon name="back" size={18} />
              </button>
            ) : null}
            {/* A thin line keeps the hospital's logo apart from the person. */}
            <span className={styles.topDivider} aria-hidden="true" />
            <PersonBadge name={staff.full_name} />
            <div className={styles.who}>
              <b>{staff.full_name}</b>
              <small>{roleWords}</small>
            </div>
            <AttentionMenu
              client={client}
              staffId={staff.id}
              myRoomId={staff.room_id}
              buttonClass={styles.topButton}
            />
            {/* Lock screen, Notifications, the guide and Sign out (request 117). */}
            <MainMenu buttonClass={styles.topButton} waiting={waitingTotal} />
          </div>
        </header>

        <div className={styles.body}>
          {/* ===== 3. Menu ===== */}
          <nav className={styles.nav} aria-label="Main menu">
            {(staff.can_admin ? [...MENU, ADMIN_ITEM] : MENU).map((item) =>
              item.ready ? (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`${styles.navItem} ${isHere(path, item.href) ? styles.on : ''}`}
                  aria-current={isHere(path, item.href) ? 'page' : undefined}
                >
                  <Icon name={item.icon} size={22} />
                  {item.label}
                  {/* Unread messages: a red bubble with the number. */}
                  {item.href === '/messages/' && unread > 0 ? (
                    <em className={styles.bubble} aria-label={`${unread} unread`}>
                      {unread > 99 ? '99+' : unread}
                    </em>
                  ) : null}
                  {item.href === '/notifications/' && waitingTotal > 0 ? (
                    <em className={styles.bubble} aria-label={`${waitingTotal} waiting`}>
                      {waitingTotal > 99 ? '99+' : waitingTotal}
                    </em>
                  ) : null}
                </Link>
              ) : (
                <span
                  key={item.href}
                  className={`${styles.navItem} ${styles.soon}`}
                  aria-disabled="true"
                >
                  <Icon name={item.icon} size={22} />
                  {item.label}
                  <em>Soon</em>
                </span>
              ),
            )}
            {/* Refresh, bottom of the menu on a computer, the only blue
                button there (Anthony, 2026-11-10). Not on a phone. */}
            <button
              type="button"
              className={`${styles.refreshSide} ${refreshing ? styles.turning : ''}`}
              onClick={refreshApp}
              aria-label="Refresh"
              title="Refresh"
            >
              <Icon name="refresh" size={18} />
              Refresh
            </button>
          </nav>

          {/* ===== 4. The screen itself ===== */}
          <main className={styles.main}>
            {/* A planned short maintenance, only around its time. */}
            <MaintenanceNotice />
            {/* The shift: everybody but the admin (request 311). */}
            {!staff.can_admin ? <ShiftGate client={client} staffId={staff.id} /> : null}
            {children}
          </main>
        </div>

        {/* New notifications, at the top (request 365). */}
        <NoticeBanners />

        {/* ===== 5. Call attention cards, over every screen ===== */}
        <AttentionAlerts client={client} staffId={staff.id} />
        {/* Sends what waited while the network was down (request 128, step 3). */}
        <OutboxSender client={client} staffId={staff.id} medical={Boolean(staff.can_medical)} />

        {/* ===== 6. Agreeing to the Terms of Use and Privacy Policy, once per
            version of the words (request 156) ===== */}
        <AgreementGate client={client} staffId={staff.id} onDone={() => setAgreementDone(true)} />

        {/* ===== 6. Install and alerts, once per device (must-do cards) ===== */}
        {/* Not on the testing site: nobody is made to install it or turn on
            alerts there (Anthony, 2026-11-12). */}
        {agreementDone && !onTestingSite() ? (
          <OnboardingGate client={client} staffId={staff.id} />
        ) : null}
      </div>
    </AttentionMenuContext.Provider>
  )
}
