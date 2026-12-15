/*
 * lib/maintenance/maintenance.ts: the times of a planned short maintenance,
 * and the words the notice shows.
 *
 * Why: Anthony, 2026-12-15: "put a notification on the screen that around
 * that time there will be a server maintenance... for a couple of minutes,
 * so they know if they experience a pause, so they can refresh. After that
 * time the notification disappears."
 *
 * How: each go-live that may pause the app gets one line in WINDOWS. The
 * notice shows from "announce" until "ends", then disappears by itself.
 *
 * Never: show a notice outside its window, or keep an old window shown.
 */

// ===== 1. The planned windows (times in West African time, +01:00) =====
export type MaintenanceWindow = {
  announce: string
  starts: string
  ends: string
  // Said once maintenance has started, when it asks something of staff.
  note?: string
}

export const WINDOWS: MaintenanceWindow[] = [
  {
    announce: '2026-12-15T12:00:00+01:00',
    starts: '2026-12-15T21:00:00+01:00',
    ends: '2026-12-15T21:45:00+01:00',
    note: 'You may be asked for your PIN once.',
  },
]

// ===== 2. What to say at a given moment, or nothing =====
// "9 pm" or "9:30 pm", in West African time.
function clock(when: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Lagos',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(when)
  const hour = parts.find((part) => part.type === 'hour')?.value ?? ''
  const minute = parts.find((part) => part.type === 'minute')?.value ?? '00'
  const half = (parts.find((part) => part.type === 'dayPeriod')?.value ?? '').toLowerCase()
  return minute === '00' ? `${hour} ${half}` : `${hour}:${minute} ${half}`
}

export function maintenanceWords(now: Date, windows: MaintenanceWindow[] = WINDOWS): string | null {
  for (const window of windows) {
    const announce = new Date(window.announce)
    const starts = new Date(window.starts)
    const ends = new Date(window.ends)
    if (now < announce || now >= ends) continue
    if (now < starts) {
      return `Short maintenance tonight at ${clock(starts)}, for a few minutes. If a screen stops, refresh it.`
    }
    const after = window.note ? ` ${window.note}` : ''
    return `Maintenance now, for a few minutes. If a screen stops, refresh it.${after}`
  }
  return null
}
