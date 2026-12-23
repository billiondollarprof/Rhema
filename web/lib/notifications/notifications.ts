/*
 * lib/notifications/notifications.ts: everything waiting for this person,
 * in one list (request 132).
 *
 * Why: Anthony, 2026-11-02: Notifications sits behind the menu button, so
 * "the hamburger menu will be showing a bubble, red, with... the number of
 * notifications that are unread... so it catches someone's eye."
 *
 * What counts, from what the app already knows (no new data is kept):
 *   - messages to your room not read yet, per room
 *   - announcements you have not tapped Got it on
 *   - lab results ready for tests you asked for
 *   - work waiting for your role: bills, tests and drugs to pay for
 *     (Front Desk), tests sent to the Lab or paid (Laboratory), prescriptions
 *     sent to the Pharmacy or paid (Pharmacy)
 *   - patients waiting in your room (doctors, nurses, matron, Lab, Pharmacy)
 * Anthony, 2026-11-10: "everyone gets their appropriate notifications...
 * admins should not get bubbles that belong to pharmacy, lab or front desk."
 * So the work lists follow the person's ROLE, and an admin (who has no
 * role of their own in those jobs) gets none of them. An unpaid test or
 * prescription sent to the Front Desk only does not count for the Lab or
 * Pharmacy until it is paid; one sent to them too counts at once (request
 * 233, 2026-11-20).
 * Each line says what it is in a whole sentence. Tapped, it unfolds in
 * place and shows each thing waiting, with one button that goes straight
 * to where it is dealt with (Anthony, 2026-11-04: "just be clicking a maybe
 * a drop down to review all the notification... fold it back, open the
 * next one"). The bubble is the sum of the numbers, except that a message,
 * an announcement, a result ready or a prescription dispensed stops counting
 * once it has been seen (request 222, lib/notifications/seen.ts). Work
 * waiting counts until it is done.
 *
 * The last list is kept in memory, so opening Notifications shows it at
 * once while a fresh one loads (request 145).
 *
 * Births (request 323): nurses and the admin are told of a mother past
 * her due date with no birth recorded.
 *
 * Never: send anybody to Home for something that has its own place.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { StaffMember } from '../auth/session'
import {
  listAwaitingPayment,
  listAwaitingTest,
  listMyReadyResults,
  type LabRequest,
} from '../lab/lab'
import {
  activeAnnouncements,
  loadMessages,
  loadReads,
  loadRooms,
  myAnnouncementReads,
} from '../messages/messages'
import {
  listMyDispensed,
  listAwaitingDispense,
  listAwaitingPayment as drugsAwaitingPayment,
  type Prescription,
} from '../pharmacy/pharmacy'
import { listBills } from '../bills/bills'
import { when } from '../record/record'
import { loadOpenQueue } from '../queue/queue'
import { knownMedicines, loadMedicines } from '../medicines/medicines'
import { actsAsDoctor, worksWithPatients } from '../auth/roles'
import { recall, remember } from '../cache/memory'
import { dayWords, dueWords, loadBirthsDue } from '../record/births'

// ===== 1. The shapes =====
// One thing waiting, shown when its notice is unfolded.
export type NoticeItem = {
  key: string
  title: string
  detail: string | null
  time: string
  // Where the button goes, or an announcement to mark as read.
  action: { label: string; href: string } | { label: string; announcement: number }
}

// card: the Lab or Pharmacy card is shown inside the notice instead of the
// items, so payment, results and dispensing are done right there.
// info: something to know (a message, an announcement, a result ready, a
// prescription dispensed); its bubble goes once it is seen (request 222).
// Every other notice is work waiting and counts until it is done.
export type Notice = {
  key: string
  count: number
  words: string
  items: NoticeItem[]
  card?: 'lab' | 'pharmacy' | 'bills'
  info?: boolean
}

const many = (count: number, one: string, more: string) => `${count} ${count === 1 ? one : more}`

function patientWords(row: { patient?: { full_name: string; patient_number: string } | null }) {
  return row.patient ? `${row.patient.full_name} · ${row.patient.patient_number}` : 'Patient'
}

function drugWords(prescription: Prescription) {
  return prescription.items.map((item) => item.drug).join(', ') || null
}

function testItems(
  requests: LabRequest[],
  action: (request: LabRequest) => { label: string; href: string },
  time: (request: LabRequest) => string,
): NoticeItem[] {
  return requests.map((request) => ({
    key: `lab-${request.id}`,
    title: patientWords(request),
    detail: request.tests.join(', '),
    time: when(time(request)),
    action: action(request),
  }))
}

// ===== 2. The last list, kept in memory for an instant open =====
export function cachedNotices(staffId: string): Notice[] | null {
  return recall<Notice[]>(staffId, 'notices')
}

// ===== 3. Load everything waiting, all at once =====
export async function loadNotices(client: SupabaseClient, staff: StaffMember): Promise<Notice[]> {
  // Only the Front Desk is told about payments to take.
  const payer = staff.role === 'front_desk'
  // Who has a room's queue to watch (the same split as the Home queue card).
  const watchesQueue = ['pharmacy', 'laboratory'].includes(staff.role) || worksWithPatients(staff)
  const empty = Promise.resolve([])
  const [
    messages,
    rooms,
    announcements,
    readAnnouncements,
    ready,
    testsToPay,
    drugsToPay,
    billsToPay,
    testsToDo,
    toDispense,
    dispensed,
    queue,
    medicines,
  ] = await Promise.all([
    staff.room_id ? loadMessages(client) : empty,
    staff.room_id ? loadRooms(client) : empty,
    activeAnnouncements(client),
    myAnnouncementReads(client, staff.id),
    listMyReadyResults(client, staff.id).then((found) => found ?? []),
    payer ? listAwaitingPayment(client).then((found) => found ?? []) : empty,
    payer ? drugsAwaitingPayment(client).then((found) => found ?? []) : empty,
    payer ? listBills(client, { toPay: true }).then((found) => found ?? []) : empty,
    staff.role === 'laboratory' ? listAwaitingTest(client).then((found) => found ?? []) : empty,
    staff.role === 'pharmacy' ? listAwaitingDispense(client).then((found) => found ?? []) : empty,
    // The person who prescribed hears it was dispensed (request 241: anybody
    // in a consulting room prescribes too).
    actsAsDoctor(staff) ? listMyDispensed(client, staff.id) : empty,
    watchesQueue ? loadOpenQueue(client) : empty,
    staff.role === 'pharmacy'
      ? loadMedicines(client, staff.id).then((lines) => lines ?? knownMedicines(staff.id))
      : empty,
  ])
  const notices: Notice[] = []

  // ----- a. Messages to my room, not read yet, per room -----
  const incoming = messages.filter((message) => message.from_room_id !== staff.room_id)
  const reads = await loadReads(
    client,
    incoming.map((message) => message.id),
  )
  const unread = incoming.filter(
    (message) =>
      !reads.some((read) => read.message_id === message.id && read.staff_id === staff.id),
  )
  // A message that tags you says so first (request 142).
  const messageItem = (message: (typeof unread)[number], href: string): NoticeItem => ({
    key: `message-${message.id}`,
    title: `${message.mention_staff === staff.id ? 'For you · ' : ''}${message.sender?.full_name ?? 'Staff'}`,
    detail: message.body,
    time: when(message.created_at),
    action: { label: 'Reply', href },
  })
  for (const room of rooms) {
    const fromRoom = unread.filter(
      (message) => message.from_room_id === room.id && !message.to_everyone,
    )
    if (fromRoom.length) {
      notices.push({
        key: `messages-${room.id}`,
        info: true,
        count: fromRoom.length,
        words: `${many(fromRoom.length, 'new message', 'new messages')} from ${room.name}.`,
        items: fromRoom.map((message) => messageItem(message, `/messages/?c=room:${room.id}`)),
      })
    }
  }
  // General, for everybody, in one notice of its own.
  const general = unread.filter((message) => message.to_everyone)
  if (general.length) {
    notices.push({
      key: 'messages-general',
      info: true,
      count: general.length,
      words: `${many(general.length, 'new message', 'new messages')} in General.`,
      items: general.map((message) => messageItem(message, '/messages/?c=general')),
    })
  }

  // ----- b. Announcements not read yet -----
  const newAnnouncements = announcements.filter((one) => !readAnnouncements.includes(one.id))
  if (newAnnouncements.length) {
    notices.push({
      key: 'announcements',
      info: true,
      count: newAnnouncements.length,
      words: `${many(newAnnouncements.length, 'new announcement', 'new announcements')}.`,
      items: newAnnouncements.map((one) => ({
        key: `announcement-${one.id}`,
        title: one.sender?.full_name ?? 'Announcement',
        detail: one.body,
        time: when(one.created_at),
        action: { label: 'Got it', announcement: one.id },
      })),
    })
  }

  // ----- c. Lab results ready for tests I asked for -----
  if (ready.length) {
    notices.push({
      key: 'results',
      card: 'lab',
      info: true,
      count: ready.length,
      words: `${many(ready.length, 'lab result is', 'lab results are')} ready for tests you asked for.`,
      items: testItems(
        ready,
        (request) => ({
          label: 'See results',
          href: `/patients/record/?p=${request.patient_id}#lab`,
        }),
        (request) => request.completed_at ?? request.requested_at,
      ),
    })
  }

  // ----- c2. My prescriptions, dispensed (request 171c) -----
  if (dispensed.length) {
    notices.push({
      key: 'dispensed',
      info: true,
      count: dispensed.length,
      words: `${many(dispensed.length, 'prescription you wrote was', 'prescriptions you wrote were')} dispensed.`,
      items: dispensed.map((prescription) => ({
        key: `dispensed-${prescription.id}`,
        title: patientWords(prescription),
        detail: drugWords(prescription),
        time: when(prescription.dispensed_at ?? prescription.prescribed_at),
        action: { label: 'Open record', href: `/patients/record/?p=${prescription.patient_id}` },
      })),
    })
  }

  // ----- d. Work waiting for my role -----
  // Bills from doctors (request 365).
  if (billsToPay.length) {
    notices.push({
      key: 'pay-bills',
      card: 'bills',
      count: billsToPay.length,
      words: `${many(billsToPay.length, 'bill is', 'bills are')} waiting for payment.`,
      items: billsToPay.map((bill) => ({
        key: `bill-${bill.id}`,
        title: patientWords(bill),
        detail: bill.lines.map((line) => line.item).join(', '),
        time: when(bill.created_at),
        action: { label: 'Take payment', href: '/#bills' },
      })),
    })
  }
  if (testsToPay.length) {
    notices.push({
      key: 'pay-tests',
      card: 'lab',
      count: testsToPay.length,
      words: `${many(testsToPay.length, 'lab request is', 'lab requests are')} waiting for payment.`,
      items: testItems(
        testsToPay,
        () => ({ label: 'Take payment', href: '/#lab' }),
        (request) => request.requested_at,
      ),
    })
  }
  if (drugsToPay.length) {
    notices.push({
      key: 'pay-drugs',
      card: 'pharmacy',
      count: drugsToPay.length,
      words: `${many(drugsToPay.length, 'prescription is', 'prescriptions are')} waiting for payment.`,
      items: drugsToPay.map((prescription) => ({
        key: `rx-${prescription.id}`,
        title: patientWords(prescription),
        detail: drugWords(prescription),
        time: when(prescription.prescribed_at),
        action: { label: 'Take payment', href: '/#pharmacy' },
      })),
    })
  }
  // Request 233 (2026-11-20): what was sent to the Lab or the Pharmacy, paid
  // or not, and what was sent to the Front Desk only once it is paid. The
  // lists already hold exactly that (listAwaitingTest, listAwaitingDispense).
  const paidTests = testsToDo
  const paidDrugs = toDispense

  // ----- d00. Medicines doctors and nurses added, waiting for the Pharmacy -----
  const toConfirm = medicines.filter((line) => line.status === 'pending' && line.is_active)
  if (toConfirm.length) {
    notices.push({
      key: 'confirm-medicines',
      count: toConfirm.length,
      words: `${many(toConfirm.length, 'medicine added by staff is', 'medicines added by staff are')} waiting for you to confirm.`,
      items: toConfirm.map((line) => ({
        key: `medicine-${line.id}`,
        title: line.strength ? `${line.name} · ${line.strength}` : line.name,
        detail: `Added by ${line.adder?.full_name ?? 'staff'}`,
        time: when(line.created_at),
        action: { label: 'Open the list', href: '/pharmacy/list/' },
      })),
    })
  }

  // ----- d0. Patients waiting in my room -----
  const mine = queue.filter((entry) => {
    if (entry.status === 'in_consultation' || entry.status === 'done') return false
    if (staff.role === 'pharmacy') return entry.room?.kind === 'pharmacy'
    if (staff.role === 'laboratory') return entry.room?.kind === 'laboratory'
    return Boolean(staff.room_id) && entry.room?.id === staff.room_id
  })
  if (mine.length) {
    const place =
      staff.role === 'pharmacy'
        ? 'the pharmacy'
        : staff.role === 'laboratory'
          ? 'the lab'
          : (staff.room?.name ?? 'your room')
    notices.push({
      key: 'room-queue',
      count: mine.length,
      words: `${many(mine.length, 'patient is', 'patients are')} waiting at ${place}.`,
      items: mine.map((entry) => ({
        key: `queue-${entry.id}`,
        title: entry.patient
          ? `${entry.patient.full_name} · ${entry.patient.patient_number}`
          : 'Patient',
        detail: entry.note,
        time: when(entry.created_at),
        action: { label: 'Open Home', href: '/#queue' },
      })),
    })
  }

  if (paidTests.length) {
    notices.push({
      key: 'do-tests',
      card: 'lab',
      count: paidTests.length,
      words: `${many(paidTests.length, 'lab request is', 'lab requests are')} waiting for you to test.`,
      items: testItems(
        paidTests,
        (request) => ({ label: 'Enter results', href: `/lab/result/?r=${request.id}` }),
        (request) => request.requested_at,
      ),
    })
  }
  if (paidDrugs.length) {
    notices.push({
      key: 'dispense',
      card: 'pharmacy',
      count: paidDrugs.length,
      words: `${many(paidDrugs.length, 'prescription is', 'prescriptions are')} waiting for you to dispense.`,
      items: paidDrugs.map((prescription) => ({
        key: `rx-${prescription.id}`,
        title: patientWords(prescription),
        detail: drugWords(prescription),
        time: when(prescription.prescribed_at),
        action: { label: 'Dispense', href: '/#pharmacy' },
      })),
    })
  }

  // ----- e. Mothers past the due date with no birth recorded (request 323),
  // for the nurses, any of whom may deliver, and the admin -----
  if (staff.role === 'nurse' || staff.role === 'admin') {
    const due = (await loadBirthsDue(client)) ?? []
    const late = due.filter((mother) => mother.days_left < 0)
    if (late.length) {
      notices.push({
        key: 'births-late',
        count: late.length,
        words: `${many(late.length, 'mother is', 'mothers are')} past the due date with no birth recorded.`,
        items: late.map((mother) => ({
          key: `birth-${mother.pregnancy_id}`,
          title: `${mother.full_name} · ${mother.patient_number}`,
          detail: mother.midwife_name ? `Last seen by ${mother.midwife_name}` : null,
          time: `${dueWords(mother.days_left)} (${dayWords(mother.due_on)})`,
          action: { label: 'Open record', href: `/patients/record/?p=${mother.mother_id}` },
        })),
      })
    }
  }

  return remember(staff.id, 'notices', notices)
}

export const totalOf = (notices: Notice[]) => notices.reduce((sum, notice) => sum + notice.count, 0)
