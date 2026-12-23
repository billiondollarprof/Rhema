/*
 * lib/notifications/banners.ts: which new notifications still show as a
 * banner at the top of the screen (request 365).
 *
 * Why: Anthony, 2026-12-23: a banner for each new notification, with an X, and
 * closing it does not change the counter.
 *
 * How: the frame (AppShell) hands over every fresh list of what is waiting.
 * A thing that was not there last time gets a banner. The first list after
 * opening the app gets none: the counter shows those. A thing dealt with, or
 * seen, takes its banner away by itself. Kept outside the screens, because
 * each screen draws the frame again.
 *
 * Never: put a patient's name on a banner. It shows on every screen.
 */
import type { Notice, NoticeItem } from './notifications'

export type Banner = { key: string; words: string; href: string }

// ===== 1. The words, by notice =====
const WORDS: Record<string, string> = {
  announcements: 'New announcement.',
  results: 'A lab result is ready for you.',
  dispensed: 'A prescription you wrote was dispensed.',
  'pay-bills': 'New bill to pay.',
  'pay-tests': 'New lab tests to pay for.',
  'pay-drugs': 'New drugs to pay for.',
  'confirm-medicines': 'New medicine to confirm.',
  'room-queue': 'A patient was sent to you.',
  'do-tests': 'New lab request to test.',
  dispense: 'New prescription to dispense.',
  'births-late': 'A mother is past the due date.',
}
const wordsFor = (key: string) =>
  WORDS[key] ??
  (key === 'messages-general'
    ? 'New message in General.'
    : key.startsWith('messages-')
      ? 'New message.'
      : 'New notification.')

// Its own place; an announcement is read in Notifications.
const hrefFor = (item: NoticeItem) => ('href' in item.action ? item.action.href : '/notifications/')

// ===== 2. What is showing now =====
let person = ''
let known: Set<string> | null = null
let showing: Banner[] = []
const listeners = new Set<() => void>()

function show(next: Banner[]) {
  if (next.length === showing.length && next.every((one, at) => one.key === showing[at].key)) return
  showing = next
  listeners.forEach((tell) => tell())
}

export function hearNotices(staffId: string, notices: Notice[], seen: Set<string>, path: string) {
  // Another person signed in on this device: start again.
  if (person !== staffId) {
    person = staffId
    known = null
    show([])
  }
  const waiting: Banner[] = notices.flatMap((notice) =>
    notice.items
      .filter((item) => !(notice.info && seen.has(item.key)))
      .map((item) => ({
        // The same request can wait in two notices, so both names go in.
        key: `${notice.key}/${item.key}`,
        words: wordsFor(notice.key),
        href: hrefFor(item),
      })),
  )
  const before = known
  const here = new Set(waiting.map((one) => one.key))
  // What was here stays known, because a list that could not be read comes
  // back empty, and a closed banner must not return when it is read again.
  // Only Messages forgets: a room uses the same key for its next message.
  known = new Set([...[...(before ?? [])].filter((key) => !key.startsWith('messages-')), ...here])
  const fresh = before
    ? waiting.filter(
        (one) =>
          !before.has(one.key) &&
          // Messages is open: the message itself is on the screen.
          !(one.key.startsWith('messages-') && path.startsWith('/messages')),
      )
    : []
  show([...fresh, ...showing.filter((one) => here.has(one.key))])
}

export const closeBanner = (key: string) => show(showing.filter((one) => one.key !== key))
export const bannersNow = () => showing
export function onBanners(tell: () => void) {
  listeners.add(tell)
  return () => {
    listeners.delete(tell)
  }
}
