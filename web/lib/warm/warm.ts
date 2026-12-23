/*
 * lib/warm/warm.ts: load each screen's data quietly after the app opens, so
 * every screen is already filled when it is tapped (requests 230b and 363).
 *
 * Why: Anthony, 2026-11-20: "before a person opens any button, at the
 * background, many of the next sections loads down." And 2026-12-23: "the
 * moment the app is loaded, so that every screen is instantly populated on
 * click." Also: "the desktop... 2 gig RAM... do it in a way that... their
 * system is still able to carry it."
 *
 * How:
 *   1. One entry per feature in WARMERS: who it is for, and what it loads.
 *      To add a feature, add an entry. An entry that fails stops only itself.
 *   2. Once per person per opening of the app, shortly after the first
 *      screen shows, one after the other with a short pause between, so the
 *      first screen and a slow network are never crowded.
 *   3. Kept in memory only (lib/cache/memory), under the same keys the
 *      screens use, so each screen shows it at once and then loads a fresh
 *      copy as usual. Nothing goes on the disk, and sign out empties it.
 *   Notifications need nothing here: the menu bubble already loads them.
 *
 * Never: keep any of this on the disk, load more than a screen would load
 * itself, load for somebody who would not see it on that screen, or load
 * anything whose reading is written in the activity log (a patient's record,
 * a stay's bill, one debt in full): nobody opened it, so the log would lie.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { ADMIN_KEY, loadAdminLists } from '@/lib/admin/admin'
import { COUNTS_KEY, KINDS_KEY, loadCounts, loadKinds } from '@/lib/automations/automations'
import { takesPayments } from '@/lib/auth/roles'
import type { StaffMember } from '@/lib/auth/session'
import { remember } from '@/lib/cache/memory'
import { DEBTS_KEY, canSeeDebts, loadDebts } from '@/lib/debts/debts'
import { EXPIRING_KEY, loadExpiring, loadMedicines } from '@/lib/medicines/medicines'
import { loadMessages, loadReads, loadRoomStaff, loadRooms } from '@/lib/messages/messages'
import { PRICES_KEY, loadPriceLists } from '@/lib/prices/usePrices'
import { WEBSITE_KEY, loadWebsite } from '@/lib/website/website'
import {
  loadLab,
  loadMoney,
  loadMyWork,
  loadPharmacy,
  loadShiftStart,
  periodRange,
} from '@/lib/history/history'

// ===== 1. One entry per feature =====
export type Warmer = {
  name: string
  // Only the people who can open that screen.
  forWhom: (staff: StaffMember) => boolean
  load: (client: SupabaseClient, staff: StaffMember) => Promise<void>
}

// Keep it only when the database answered. Null means it could not be read.
function keep<T>(staff: StaffMember, key: string, found: T | null) {
  if (found !== null) remember(staff.id, key, found)
}

export const WARMERS: Warmer[] = [
  { name: 'messages', forWhom: () => true, load: warmMessages },
  {
    name: 'debts',
    forWhom: canSeeDebts,
    load: async (client, staff) => keep(staff, DEBTS_KEY, await loadDebts(client, '', false)),
  },
  { name: 'history', forWhom: () => true, load: warmHistory },
  {
    name: 'medicines',
    forWhom: (staff) => Boolean(staff.can_pharmacy || staff.can_medical),
    // loadMedicines keeps its own list.
    load: async (client, staff) => {
      await loadMedicines(client, staff.id)
      if (staff.can_pharmacy) keep(staff, EXPIRING_KEY, await loadExpiring(client))
    },
  },
  {
    name: 'prices',
    forWhom: (staff) => Boolean(staff.can_lab || staff.can_admin),
    load: async (client, staff) => keep(staff, PRICES_KEY, await loadPriceLists(client)),
  },
  {
    name: 'admin',
    forWhom: (staff) => Boolean(staff.can_admin),
    load: async (client, staff) => keep(staff, ADMIN_KEY, await loadAdminLists(client)),
  },
  {
    name: 'automations',
    forWhom: (staff) => Boolean(staff.can_admin),
    load: async (client, staff) => {
      keep(staff, KINDS_KEY, await loadKinds(client))
      keep(staff, COUNTS_KEY, await loadCounts(client))
    },
  },
  {
    name: 'website',
    forWhom: (staff) => Boolean(staff.can_admin),
    load: async (client, staff) => keep(staff, WEBSITE_KEY, await loadWebsite(client)),
  },
]

// ===== 2. Once per person per opening of the app =====
const warmed = new Set<string>()
const FIRST_WAIT = 1500
const BETWEEN = 400

const pause = (ms: number) => new Promise((done) => window.setTimeout(done, ms))

export function warmUp(client: SupabaseClient, staff: StaffMember) {
  if (warmed.has(staff.id)) return
  warmed.add(staff.id)
  void (async () => {
    await pause(FIRST_WAIT)
    await runWarmers(client, staff, WARMERS, BETWEEN)
  })()
}

// One after the other. One that fails never stops the next.
export async function runWarmers(
  client: SupabaseClient,
  staff: StaffMember,
  warmers: Warmer[],
  between: number,
) {
  for (const one of warmers) {
    if (!one.forWhom(staff)) continue
    try {
      await one.load(client, staff)
    } catch {
      // No network: the screen loads it when opened, as before.
    }
    await pause(between)
  }
}

// ===== 3. Messages: the same four things the Messages screen loads =====
async function warmMessages(client: SupabaseClient, staff: StaffMember) {
  const [rooms, people, messages] = await Promise.all([
    loadRooms(client),
    loadRoomStaff(client),
    loadMessages(client),
  ])
  remember(staff.id, 'rooms', rooms)
  remember(staff.id, 'room-staff', people)
  remember(staff.id, 'messages', messages)
  remember(
    staff.id,
    'message-reads',
    await loadReads(
      client,
      messages.map((message) => message.id),
    ),
  )
}

// ===== 4. History: the period it opens on, for the parts this person sees =====
export type WarmHistory = {
  shiftStart: Date
  money: Awaited<ReturnType<typeof loadMoney>> | null
  lab: Awaited<ReturnType<typeof loadLab>> | null
  pharmacy: Awaited<ReturnType<typeof loadPharmacy>> | null
  work: Awaited<ReturnType<typeof loadMyWork>> | null
}

export const HISTORY_KEY = 'history-default'

async function warmHistory(client: SupabaseClient, staff: StaffMember) {
  const frontDesk = staff.role === 'front_desk' && !staff.can_admin
  const shiftStart = (await loadShiftStart(client)) ?? new Date(new Date().setHours(0, 0, 0, 0))
  const range = frontDesk ? { from: shiftStart, to: new Date() } : periodRange('today')
  if (!range) return
  const seesMoney = takesPayments(staff)
  const [money, lab, pharmacy, work] = await Promise.all([
    seesMoney ? loadMoney(client, range.from, range.to, false, null) : null,
    staff.role === 'laboratory' ? loadLab(client, range.from, range.to) : null,
    staff.role === 'pharmacy' ? loadPharmacy(client, range.from, range.to) : null,
    staff.can_medical ? loadMyWork(client, range.from, range.to) : null,
  ])
  remember<WarmHistory>(staff.id, HISTORY_KEY, { shiftStart, money, lab, pharmacy, work })
}
