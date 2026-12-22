/*
 * worker/src/messaging.ts: messages to patients, WhatsApp first, SMS when
 * WhatsApp says the message failed (requests 312, 316, 317).
 *
 * Why: Anthony, 2026-12-14: "once it fails, let's go to SMS in seconds...
 * There's nothing like a retry. Idempotency... the quick reply talks with
 * our platform... when somebody sends a message on WhatsApp, they'll read
 * it inside the app."
 *
 * How it works:
 *   1. The timer (every 2 hours, 08:17 to 18:17 in Lagos) asks the database
 *      to fill today's queue, then takes one message at a time and sends
 *      it. The database decides who is due and refuses doubles; this file
 *      only carries messages.
 *   2. Meta calls /api/whatsapp/webhook with news: sent, delivered, read or
 *      failed, and with what patients send (words, or a quick reply). Only
 *      news for OUR number counts: the WhatsApp Business account is shared.
 *      A failed message is sent by SMS at once, once.
 *   3. The SMS company calls /api/sms/report (delivered or failed) and
 *      /api/sms/incoming (a reply such as STOP), with our key in the address.
 *   4. The admin answers a patient from the Messages place
 *      (/api/messages/answer), signed in, within WhatsApp's 24 hours.
 *
 * The Worker reaches the database with the shared secret it already holds
 * for alerts (PUSH_SECRET). That secret opens the messenger functions only.
 * On the testing site MESSAGES_ONLY_TO lists the only numbers that may get
 * a message, so made up patients never message a real person.
 *
 * Never: send anything the database did not hand over; send a message
 * twice; log a phone, a name or the words.
 */

import { sameSecret } from './secrets'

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

const GRAPH = 'https://graph.facebook.com/v21.0'
const SMS_URL = 'https://api.africastalking.com/version1/messaging'
const HOSPITAL = 'RHEMA Medical Center'
const FIRST_NOTE = `${HOSPITAL} sends only reminders and check-ins. No adverts.`
// No two-way SMS number (it costs extra): the front desk stops them
// (Anthony, 2026-12-17).
const SMS_STOP = 'To stop these messages, tell our front desk.'
const MAX_PER_RUN = 300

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
const WITH_DATE = new Set([
  'antenatal_tomorrow',
  'appointment_tomorrow',
  'vaccine_tomorrow',
  'vaccine_missed',
])

type Send = typeof fetch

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

function ready(env: MessagingEnv): boolean {
  return Boolean(env.SUPABASE_URL && env.SUPABASE_KEY && env.PUSH_SECRET)
}

// Calls one database door. As the Worker (the shared secret goes in the
// arguments), or as a signed in person when a token is given.
async function rpc(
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

const worker = (env: MessagingEnv) => ({ secret: env.PUSH_SECRET })

// ===== 3. Sending =====
// Each answers { ok, id } or { ok: false, error }. Never throws.
type Sent = { ok: true; id: string } | { ok: false; error: string }

async function whatsapp(env: MessagingEnv, send: Send, body: unknown): Promise<Sent> {
  if (!env.WHATSAPP_TOKEN || !env.WHATSAPP_PHONE_ID)
    return { ok: false, error: 'WhatsApp not set up' }
  try {
    const response = await send(`${GRAPH}/${env.WHATSAPP_PHONE_ID}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.WHATSAPP_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })
    const answer = (await response.json().catch(() => ({}))) as {
      messages?: { id?: string }[]
      error?: { code?: number; message?: string }
    }
    const id = answer.messages?.[0]?.id
    if (response.ok && id) return { ok: true, id }
    // Meta's own words come after the number (no patient detail in them),
    // so the reason on the testing screen says what Meta refused.
    const words = answer.error?.message ? `: ${answer.error.message.slice(0, 120)}` : ''
    return { ok: false, error: `WhatsApp ${answer.error?.code ?? response.status}${words}` }
  } catch {
    return { ok: false, error: 'WhatsApp could not be reached' }
  }
}

// A reminder or a greeting: the approved template, with the patient's first
// name (and the date for a day-before reminder). No buttons: the templates
// were approved without the 👍 👎 quick replies (Anthony, 2026-12-18,
// docs/WHATSAPP-TEMPLATES.md), and Meta refuses a message whose parts do not
// match the approved template. Put the buttons back here only when the
// templates get them again.
export function templateBody(message: Claimed): unknown {
  const gaps = [{ type: 'text', text: message.name || 'there' }]
  if (WITH_DATE.has(message.kind)) gaps.push({ type: 'text', text: dayWords(message.about_on) })
  return {
    messaging_product: 'whatsapp',
    to: message.to,
    type: 'template',
    template: {
      name: message.template,
      language: { code: 'en' },
      components: [{ type: 'body', parameters: gaps }],
    },
  }
}

function textBody(to: string, words: string): unknown {
  return { messaging_product: 'whatsapp', to, type: 'text', text: { body: words } }
}

function askStopBody(to: string): unknown {
  return {
    messaging_product: 'whatsapp',
    to,
    type: 'interactive',
    interactive: {
      type: 'button',
      body: { text: WORDS.askStop },
      action: {
        buttons: [
          { type: 'reply', reply: { id: 'stop', title: WORDS.stopButton } },
          { type: 'reply', reply: { id: 'keep', title: WORDS.keepButton } },
        ],
      },
    },
  }
}

async function sms(env: MessagingEnv, send: Send, to: string, words: string): Promise<Sent> {
  if (!env.SMS_API_KEY || !env.SMS_USERNAME) return { ok: false, error: 'SMS not set up' }
  try {
    const form = new URLSearchParams({ username: env.SMS_USERNAME, to: `+${to}`, message: words })
    if (env.SMS_SENDER) form.set('from', env.SMS_SENDER)
    const response = await send(SMS_URL, {
      method: 'POST',
      headers: {
        apiKey: env.SMS_API_KEY,
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    })
    const answer = (await response.json().catch(() => ({}))) as {
      SMSMessageData?: { Recipients?: { status?: string; messageId?: string }[] }
    }
    const first = answer.SMSMessageData?.Recipients?.[0]
    if (response.ok && first?.status === 'Success' && first.messageId)
      return { ok: true, id: first.messageId }
    return { ok: false, error: `SMS ${first?.status ?? response.status}` }
  } catch {
    return { ok: false, error: 'SMS could not be reached' }
  }
}

// ===== 4. One message: WhatsApp, then SMS if WhatsApp refused =====
// The database decides each step; this only does what it answers.
async function sendSms(
  env: MessagingEnv,
  send: Send,
  message: Claimed,
  whatsappError?: string,
): Promise<string> {
  const result = allowedHere(env, message.to)
    ? await sms(env, send, message.to, smsWords(message))
    : ({ ok: false, error: 'testing: not on the allowed list' } as Sent)
  const answer = (await rpc(env, send, 'messenger_sent', {
    ...worker(env),
    queue_id: message.id,
    accepted: result.ok,
    provider_id: result.ok ? result.id : null,
    error: result.ok ? null : result.error,
  })) as { result?: string }
  const outcome = answer.result ?? 'unknown'
  // On the testing site, say why a message did not go, so the admin sees it
  // under "Send waiting messages now". Never on live: counts only there.
  if (env.MESSAGES_ONLY_TO && outcome === 'not_reached') {
    const reasons = [whatsappError, result.ok ? '' : result.error].filter(Boolean).join('; ')
    return `not_reached (${reasons})`
  }
  return outcome
}

// After the database turned a WhatsApp failure into an SMS.
async function followUp(
  env: MessagingEnv,
  send: Send,
  answer: unknown,
  whatsappError?: string,
): Promise<string> {
  const next = answer as { result?: string } & Partial<Claimed>
  if (next.result !== 'send_sms' || typeof next.id !== 'number' || typeof next.to !== 'string')
    return next.result ?? 'unknown'
  return sendSms(env, send, next as Claimed, whatsappError)
}

export async function sendOne(env: MessagingEnv, send: Send, message: Claimed): Promise<string> {
  if (message.channel === 'sms') return sendSms(env, send, message)
  const result = allowedHere(env, message.to)
    ? await whatsapp(env, send, templateBody(message))
    : ({ ok: false, error: 'testing: not on the allowed list' } as Sent)
  const answer = await rpc(env, send, 'messenger_sent', {
    ...worker(env),
    queue_id: message.id,
    accepted: result.ok,
    provider_id: result.ok ? result.id : null,
    error: result.ok ? null : result.error,
  })
  return followUp(env, send, answer, result.ok ? undefined : result.error)
}

// ===== 5. The timer: fill today's queue and send it =====
// On the live site only between 07:00 and 18:59 UTC (08:00 to 19:59 in
// Lagos), so nobody is messaged at night. The testing site, which sends only
// to the numbers on its testing list, may send at any hour, so Anthony can
// test in the evening (2026-12-18). Answers a line for the log: counts only.
export async function runMessages(
  env: MessagingEnv,
  when: Date,
  send: Send = fetch,
): Promise<string> {
  if (!ready(env)) return 'Messages: not set up, nothing sent.'
  if (!env.WHATSAPP_TOKEN && !env.SMS_API_KEY)
    return 'Messages: no WhatsApp or SMS key yet, nothing sent.'
  const hour = when.getUTCHours()
  const testingOnly = Boolean(env.MESSAGES_ONLY_TO?.trim())
  if (!testingOnly && (hour < 7 || hour > 18)) return 'Messages: night time, nothing sent.'

  const added = (await rpc(env, send, 'messenger_queue_today', worker(env))) as number
  const outcomes: Record<string, number> = {}
  for (let i = 0; i < MAX_PER_RUN; i++) {
    const message = (await rpc(env, send, 'messenger_claim', worker(env))) as Claimed | null
    if (!message) break
    const outcome = await sendOne(env, send, message)
    outcomes[outcome] = (outcomes[outcome] ?? 0) + 1
  }
  const counts = Object.entries(outcomes)
    .map(([outcome, n]) => `${n} ${outcome}`)
    .join(', ')
  return `Messages: ${added} queued, ${counts || 'nothing to send'}.`
}

// ===== 6. Meta's webhook =====

// Meta signs every call with the app secret (X-Hub-Signature-256).
export async function signedByMeta(
  raw: string,
  header: string | null,
  appSecret: string,
): Promise<boolean> {
  const given = (header ?? '').replace(/^sha256=/, '')
  if (!/^[0-9a-f]{64}$/.test(given)) return false
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(appSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(raw)))
  const expected = Array.from(mac, (b) => b.toString(16).padStart(2, '0')).join('')
  let difference = 0
  for (let i = 0; i < 64; i++) difference |= expected.charCodeAt(i) ^ given.charCodeAt(i)
  return difference === 0
}

type MetaMessage = {
  from?: string
  id?: string
  type?: string
  text?: { body?: string }
  button?: { payload?: string; text?: string }
  interactive?: { button_reply?: { id?: string; title?: string } }
  context?: { id?: string }
}

// What a patient sent, as words and a button (like, dislike, stop, keep).
export function readIncoming(m: MetaMessage): { words: string | null; button: string | null } {
  if (m.type === 'button') {
    const pressed = (m.button?.payload ?? '').split(':')[0]
    return { words: m.button?.text ?? null, button: pressed || null }
  }
  if (m.type === 'interactive') {
    return {
      words: m.interactive?.button_reply?.title ?? null,
      button: m.interactive?.button_reply?.id ?? null,
    }
  }
  if (m.type === 'text') return { words: m.text?.body ?? null, button: null }
  const kinds: Record<string, string> = {
    image: '(sent a photo)',
    audio: '(sent a voice note)',
    video: '(sent a video)',
    document: '(sent a document)',
    sticker: '(sent a sticker)',
    location: '(sent a location)',
    contacts: '(sent a contact)',
  }
  return { words: kinds[m.type ?? ''] ?? '(sent a message the app cannot show)', button: null }
}

// The Worker's own answer to a quick reply, sent and kept in the conversation.
async function autoReply(env: MessagingEnv, send: Send, to: string, body: unknown, words: string) {
  const result = allowedHere(env, to) ? await whatsapp(env, send, body) : null
  await rpc(env, send, 'messenger_auto_reply', {
    ...worker(env),
    to_phone: to,
    words,
    provider_id: result?.ok ? result.id : null,
  })
}

export async function whatsappWebhook(
  request: Request,
  env: MessagingEnv,
  send: Send = fetch,
): Promise<Response> {
  const url = new URL(request.url)

  // Meta checks the address once, when it is set up.
  if (request.method === 'GET') {
    // The token is compared without leaking timing (request 327c).
    const ok =
      Boolean(env.WHATSAPP_VERIFY_TOKEN) &&
      url.searchParams.get('hub.mode') === 'subscribe' &&
      (await sameSecret(
        url.searchParams.get('hub.verify_token') ?? '',
        env.WHATSAPP_VERIFY_TOKEN ?? '',
      ))
    return ok
      ? new Response(url.searchParams.get('hub.challenge') ?? '', { status: 200 })
      : new Response('Not allowed', { status: 403 })
  }

  if (!ready(env) || !env.WHATSAPP_APP_SECRET) return new Response('Not set up', { status: 503 })
  const raw = await request.text()
  if (
    !(await signedByMeta(raw, request.headers.get('X-Hub-Signature-256'), env.WHATSAPP_APP_SECRET))
  )
    return new Response('Not allowed', { status: 401 })

  let payload: {
    entry?: {
      changes?: {
        value?: {
          metadata?: { phone_number_id?: string }
          statuses?: { id?: string; status?: string; errors?: { code?: number }[] }[]
          messages?: MetaMessage[]
        }
      }[]
    }[]
  }
  try {
    payload = JSON.parse(raw)
  } catch {
    return new Response('Bad request', { status: 400 })
  }

  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = change.value
      // The account is shared with another business: only our number counts.
      if (!value || value.metadata?.phone_number_id !== env.WHATSAPP_PHONE_ID) continue

      for (const status of value.statuses ?? []) {
        if (!status.id || !status.status) continue
        const answer = await rpc(env, send, 'messenger_whatsapp_status', {
          ...worker(env),
          provider_id: status.id,
          news: status.status,
          error: status.errors?.[0]?.code ? String(status.errors[0].code) : null,
        })
        await followUp(env, send, answer)
      }

      for (const m of value.messages ?? []) {
        if (!m.from || !m.id) continue
        const { words, button } = readIncoming(m)
        const answer = (await rpc(env, send, 'messenger_incoming', {
          ...worker(env),
          from_phone: m.from,
          via: 'whatsapp',
          provider_id: m.id,
          words,
          button,
          answers_provider_id: m.context?.id ?? null,
        })) as { reply?: string; to?: string }
        if (!answer.to) continue
        if (answer.reply === 'ask_stop')
          await autoReply(env, send, answer.to, askStopBody(answer.to), WORDS.askStop)
        if (answer.reply === 'stopped')
          await autoReply(env, send, answer.to, textBody(answer.to, WORDS.stopped), WORDS.stopped)
        if (answer.reply === 'kept')
          await autoReply(env, send, answer.to, textBody(answer.to, WORDS.kept), WORDS.kept)
      }
    }
  }
  // Meta sends the same news again until it hears 200.
  return new Response('OK', { status: 200 })
}

// ===== 7. The SMS company's calls =====
// It cannot sign its calls, so the address carries our key.
async function smsCaller(request: Request, env: MessagingEnv): Promise<URLSearchParams | Response> {
  if (!ready(env) || !env.SMS_CALLBACK_KEY) return new Response('Not set up', { status: 503 })
  const key = new URL(request.url).searchParams.get('key') ?? ''
  // Compared without leaking timing or length (request 327c).
  if (!(await sameSecret(key, env.SMS_CALLBACK_KEY)))
    return new Response('Not allowed', { status: 401 })
  return new URLSearchParams(await request.text())
}

export async function smsReport(
  request: Request,
  env: MessagingEnv,
  send: Send = fetch,
): Promise<Response> {
  const form = await smsCaller(request, env)
  if (form instanceof Response) return form
  const id = form.get('id')
  const status = form.get('status') ?? ''
  // Only the last word counts: delivered, or failed for good.
  if (id && (status === 'Success' || status === 'Failed' || status === 'Rejected')) {
    await rpc(env, send, 'messenger_sms_status', {
      ...worker(env),
      provider_id: id,
      delivered: status === 'Success',
      error: status === 'Success' ? null : (form.get('failureReason') ?? status),
    })
  }
  return new Response('OK', { status: 200 })
}

export async function smsIncoming(
  request: Request,
  env: MessagingEnv,
  send: Send = fetch,
): Promise<Response> {
  const form = await smsCaller(request, env)
  if (form instanceof Response) return form
  const from = form.get('from')
  const id = form.get('id')
  if (from && id) {
    await rpc(env, send, 'messenger_incoming', {
      ...worker(env),
      from_phone: from,
      via: 'sms',
      provider_id: `sms:${id}`,
      words: form.get('text'),
      button: null,
      answers_provider_id: null,
    })
  }
  return new Response('OK', { status: 200 })
}

// ===== 8. The admin answers a patient =====
// Signed in as the admin: the database checks it is the admin, that the
// patient wrote on WhatsApp in the last 24 hours, and that it is not a
// double tap, then hands over the number to send to.
function tokenFrom(request: Request): string | null {
  const header = request.headers.get('Authorization') ?? ''
  const match = header.match(/^Bearer ([A-Za-z0-9._-]{20,4000})$/)
  return match ? match[1] : null
}

export async function answerPatient(
  request: Request,
  env: MessagingEnv,
  send: Send = fetch,
): Promise<Response> {
  if (!env.SUPABASE_URL || !env.SUPABASE_KEY)
    return Response.json({ result: 'not_set_up' }, { status: 503 })
  const token = tokenFrom(request)
  if (!token) return Response.json({ result: 'sign_in' }, { status: 401 })
  let phone = ''
  let words = ''
  try {
    const body = (await request.json()) as { phone?: unknown; words?: unknown }
    phone = typeof body.phone === 'string' ? body.phone : ''
    words = typeof body.words === 'string' ? body.words : ''
  } catch {
    return Response.json({ result: 'bad_request' }, { status: 400 })
  }
  if (!/^0[0-9]{10}$/.test(phone) || !words.trim() || words.length > 4096)
    return Response.json({ result: 'bad_request' }, { status: 400 })

  let start: { result?: string; id?: number; to?: string }
  try {
    start = (await rpc(
      env,
      send,
      'messages_answer_start',
      { to_phone: phone, words },
      token,
    )) as typeof start
  } catch {
    return Response.json({ result: 'not_allowed' }, { status: 403 })
  }
  if (start.result !== 'send' || !start.id || !start.to)
    return Response.json({ result: start.result })

  const sent = allowedHere(env, start.to)
    ? await whatsapp(env, send, textBody(start.to, words.trim()))
    : ({ ok: false, error: 'testing: not on the allowed list' } as Sent)
  await rpc(
    env,
    send,
    'messages_answer_result',
    { answer_id: start.id, provider_id: sent.ok ? sent.id : null },
    token,
  )
  return Response.json({ result: sent.ok ? 'sent' : 'failed' })
}

// ===== 9. Testing only: send the waiting messages now (request 337) =====
// The testing site has no timer (wrangler.jsonc), so Anthony can test a
// message by hand: queue it (for example "Tell the patient the results are
// ready"), then the admin presses "Send waiting messages now" in
// Automations. GET says whether this site offers it; POST runs the timer's
// work once. Only where MESSAGES_ONLY_TO is set (testing), so only the
// numbers on that list can ever get a message, and only for a signed in
// admin (the database's admin check on messages_summary).
//
// Never: answer anything on the live site, where MESSAGES_ONLY_TO is unset.
export async function runNowOnTesting(
  request: Request,
  env: MessagingEnv,
  send: Send = fetch,
  now: Date = new Date(),
): Promise<Response> {
  if (!env.MESSAGES_ONLY_TO) return Response.json({ error: 'Not found' }, { status: 404 })
  if (request.method === 'GET') return Response.json({ testing: true })
  if (!env.SUPABASE_URL || !env.SUPABASE_KEY)
    return Response.json({ result: 'not_set_up' }, { status: 503 })
  const token = tokenFrom(request)
  if (!token) return Response.json({ result: 'sign_in' }, { status: 401 })
  const today = now.toISOString().slice(0, 10)
  try {
    await rpc(env, send, 'messages_summary', { from_day: today, to_day: today }, token)
  } catch {
    return Response.json({ result: 'not_allowed' }, { status: 403 })
  }
  return Response.json({ result: await runMessages(env, now, send) })
}
