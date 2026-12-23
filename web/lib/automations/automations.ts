/*
 * lib/automations/automations.ts: what the Automations page reads and changes
 * for messages to patients (request 317).
 *
 * Why: one place for the database calls and the Worker call, so the two
 * parts of the page (the messages, and the conversations) stay short.
 *
 * Never: read a table directly. Every call goes through a database function
 * that checks who is asking (the admin, for anything a patient wrote).
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { pinRefusal, type PinResult } from '@/lib/pin/pin'

// Where the page's two lists are kept in memory.
export const KINDS_KEY = 'message-kinds'
export const COUNTS_KEY = 'message-counts'

// ===== 1. The kinds of message =====
export type Kind = {
  key: string
  title: string
  sort: number
  channel: 'whatsapp' | 'sms'
  switched_on: boolean
}

export type Counts = {
  kind: string
  waiting: number
  by_whatsapp: number
  by_sms: number
  not_reached: number
  cancelled: number
  likes: number
  dislikes: number
  stops: number
}

// When each kind goes, in the words a nurse would use.
export const WHEN: Record<string, string> = {
  antenatal_tomorrow:
    'The day before the antenatal visit, when the visit was set 7 or more days ahead.',
  antenatal_today: 'On the morning of the antenatal visit, when it was set less than 7 days ahead.',
  appointment_tomorrow:
    'The day before the doctor’s "Comes back" day, when it was set 7 or more days ahead.',
  appointment_today:
    'On the morning of the "Comes back" day, when it was set less than 7 days ahead.',
  check_in: '3 days after discharge.',
  birthday: 'On the patient’s birthday.',
  vaccine_tomorrow:
    'The day before each of the baby’s vaccines, once the first vaccine is recorded here.',
  vaccine_missed: '7 days after a vaccine day, when the vaccines were not recorded.',
  lab_ready:
    'The day the results are complete, when the test was asked for on an earlier day. Outpatients only. On the same day, the Lab’s button sends it.',
}

export async function loadKinds(client: SupabaseClient): Promise<Kind[] | null> {
  const { data, error } = await client
    .from('message_kinds')
    .select('key, title, sort, channel, switched_on')
    .order('sort')
  return error ? null : ((data ?? []) as Kind[])
}

// The last 7 days, the admin only. Null for anybody else, or offline.
export async function loadCounts(client: SupabaseClient): Promise<Counts[] | null> {
  const to = new Date()
  const from = new Date(to.getTime() - 6 * 86400000)
  const day = (d: Date) => d.toISOString().slice(0, 10)
  const { data, error } = await client.rpc('messages_summary', {
    from_day: day(from),
    to_day: day(to),
  })
  return error ? null : ((data ?? []) as Counts[])
}

// Switch a kind on or off, or change how it goes first. Answers null when
// it saved, or the words to show.
export async function setKind(
  client: SupabaseClient,
  key: string,
  on: boolean,
  channel: 'whatsapp' | 'sms',
  pin: string,
): Promise<PinResult> {
  const { data, error } = await client.rpc('set_message_kind', {
    kind_key: key,
    turn_on: on,
    how: channel,
    pin,
  })
  const refused = pinRefusal(data)
  if (refused) return refused
  if (error || data !== 'done') return 'That did not save. Check the internet and try again.'
  return null
}

// ===== 2. The conversations =====
export type Conversation = {
  phone: string
  names: string | null
  last_words: string | null
  last_button: string | null
  last_at: string
  last_direction: 'in' | 'out'
  unread: number
  can_answer: boolean
  stopped: boolean
}

export type Line = {
  id: number
  direction: 'in' | 'out'
  channel: 'whatsapp' | 'sms'
  body: string | null
  button: string | null
  status: string | null
  sent_by_name: string | null
  created_at: string
  about_kind: string | null
}

// What a quick reply button looks like in the conversation.
export const BUTTON_WORDS: Record<string, string> = {
  like: '👍',
  dislike: '👎',
  stop: 'Stop messages',
  keep: 'Keep them',
}

export async function loadConversations(client: SupabaseClient): Promise<Conversation[] | null> {
  const { data, error } = await client.rpc('messages_inbox')
  return error ? null : ((data ?? []) as Conversation[])
}

export async function loadLines(client: SupabaseClient, phone: string): Promise<Line[] | null> {
  const { data, error } = await client.rpc('messages_thread', { with_phone: phone })
  return error ? null : ((data ?? []) as Line[])
}

// The admin's answer, through the Worker (it holds the WhatsApp key). The
// database checks again that it is the admin and that WhatsApp's 24 hours
// are still open. Answers what happened, in words to show, or null if sent.
const ANSWER_WORDS: Record<string, string> = {
  window_closed:
    'WhatsApp allows an answer only within 24 hours of the patient’s last message. Please call the patient.',
  stopped: 'This patient stopped messages, so nothing was sent.',
  already: 'That answer was already sent.',
  failed: 'WhatsApp did not take it. Try again.',
  not_set_up: 'WhatsApp is not connected yet.',
  empty: 'Write the answer first.',
}

export async function sendAnswer(
  client: SupabaseClient,
  phone: string,
  words: string,
): Promise<string | null> {
  const { data } = await client.auth.getSession()
  const token = data.session?.access_token
  if (!token) return 'Please sign in again.'
  try {
    const response = await fetch('/api/messages/answer', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone, words }),
    })
    const answer = (await response.json().catch(() => ({}))) as { result?: string }
    if (answer.result === 'sent') return null
    return ANSWER_WORDS[answer.result ?? ''] ?? 'That did not go. Check the internet and try again.'
  } catch {
    return 'That did not go. Check the internet and try again.'
  }
}
