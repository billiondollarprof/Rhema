/*
 * What every part of messaging needs: its settings, its words, phone
 * numbers, and asking the database.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: log a phone number or a message's words.
 */

// ===== 1. What this part is given =====
export interface MessagingEnv {
  SUPABASE_URL?: string
  SUPABASE_KEY?: string
  PUSH_SECRET?: string
  // Meta's WhatsApp Cloud API (Cloudflare secrets).
  WHATSAPP_TOKEN?: string
  WHATSAPP_PHONE_ID?: string
  WHATSAPP_APP_SECRET?: string
  WHATSAPP_VERIFY_TOKEN?: string
  // The SMS company (Africa's Talking): key, account name, sender name,
  // and the key it must show when it calls us back.
  SMS_API_KEY?: string
  SMS_USERNAME?: string
  SMS_SENDER?: string
  SMS_CALLBACK_KEY?: string
  // Testing only: the numbers that may get a message (234..., commas).
  MESSAGES_ONLY_TO?: string
}

export const GRAPH = 'https://graph.facebook.com/v21.0'
export const SMS_URL = 'https://api.africastalking.com/version1/messaging'
const HOSPITAL = 'RHEMA Medical Center'
const FIRST_NOTE = `${HOSPITAL} sends only reminders and check-ins. No adverts.`
// No two-way SMS number (it costs extra): the front desk stops them
// (Anthony, 2026-12-17).
const SMS_STOP = 'To stop these messages, tell our front desk.'
export const MAX_PER_RUN = 300

// What the Worker says back to a quick reply. Kept short and calm.
export const WORDS = {
  askStop: `Would you like to stop these messages from ${HOSPITAL}?`,
  stopButton: 'Stop messages',
  keepButton: 'Keep them',
  stopped: `Done. You will get no more messages from ${HOSPITAL}.`,
  kept: 'Thank you. You will keep getting your reminders.',
}

// The kinds whose template carries the date as its second gap. The baby's
// vaccines, the day before and when missed, carry it too (request 323).
export const WITH_DATE = new Set([
  'antenatal_tomorrow',
  'appointment_tomorrow',
  'vaccine_tomorrow',
  'vaccine_missed',
])

export type Send = typeof fetch

export type Claimed = {
  id: number
  channel?: 'whatsapp' | 'sms'
  to: string
  name: string
  about_on: string
  kind: string
  template?: string
  sms_text: string
  first_message: boolean
}

// ===== 2. Small helpers =====

// "2026-12-15" -> "Tuesday 15 December".
export function dayWords(isoDay: string): string {
  const day = new Date(`${isoDay}T12:00:00Z`)
  if (Number.isNaN(day.getTime())) return isoDay
  return day.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  })
}

// The SMS words for one patient: the kind's words with the gaps filled, the
// first-message note when it is their first, and how to stop.
export function smsWords(message: Claimed): string {
  const filled = message.sms_text
    .replaceAll('{name}', message.name || 'there')
    .replaceAll('{date}', dayWords(message.about_on))
  return [filled, message.first_message ? FIRST_NOTE : '', SMS_STOP].filter(Boolean).join(' ')
}

// One phone number in one shape, so two ways of writing the same number
// match: digits only, and a Nigerian 0 at the front becomes 234.
// "0803 000 8505", "+234 803 000 8505" and "2348030008505" all give
// "2348030008505".
export function samePhone(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  if (digits.length === 11 && digits.startsWith('0')) return `234${digits.slice(1)}`
  return digits
}

// May this number get a message here? Everywhere on live; only the listed
// numbers on testing. The testing list may be written in any of the usual
// ways (with 0, +234 or spaces; commas or new lines between numbers).
export function allowedHere(env: MessagingEnv, to: string): boolean {
  if (!env.MESSAGES_ONLY_TO) return true
  const listed = env.MESSAGES_ONLY_TO.split(/[,;\n]+/)
    .map(samePhone)
    .filter(Boolean)
  return listed.includes(samePhone(to))
}

export function ready(env: MessagingEnv): boolean {
  return Boolean(env.SUPABASE_URL && env.SUPABASE_KEY && env.PUSH_SECRET)
}

// Calls one database door. As the Worker (the shared secret goes in the
// arguments), or as a signed in person when a token is given.
export async function rpc(
  env: MessagingEnv,
  send: Send,
  name: string,
  args: Record<string, unknown>,
  token?: string,
): Promise<unknown> {
  const headers: Record<string, string> = {
    apikey: env.SUPABASE_KEY ?? '',
    'Content-Type': 'application/json',
  }
  if (token) headers.Authorization = `Bearer ${token}`
  const response = await send(`${env.SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(args),
  })
  if (!response.ok) throw new Error(`database ${name} answered ${response.status}`)
  return (await response.json()) as unknown
}

export const worker = (env: MessagingEnv) => ({ secret: env.PUSH_SECRET })

// ===== 3. Sending =====
// Each answers { ok, id } or { ok: false, error }. Never throws.
export type Sent = { ok: true; id: string } | { ok: false; error: string }

// ===== 8. The admin answers a patient =====
// Signed in as the admin: the database checks it is the admin, that the
// patient wrote on WhatsApp in the last 24 hours, and that it is not a
// double tap, then hands over the number to send to.
export function tokenFrom(request: Request): string | null {
  const header = request.headers.get('Authorization') ?? ''
  const match = header.match(/^Bearer ([A-Za-z0-9._-]{20,4000})$/)
  return match ? match[1] : null
}
