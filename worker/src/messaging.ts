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
 *
 * Its pieces are in messaging/ (request 363, 2026-12-23).
 */
import {
  type MessagingEnv,
  type Send,
  type Claimed,
  allowedHere,
  type Sent,
  rpc,
  worker,
  ready,
  MAX_PER_RUN,
  tokenFrom,
} from './messaging/shared'
import { followUp, sendSms } from './messaging/sms'
import { whatsapp, templateBody, textBody } from './messaging/whatsapp'

// Kept reachable from here, so nobody who uses them had to change.
export {
  type MessagingEnv,
  WORDS,
  type Claimed,
  dayWords,
  smsWords,
  samePhone,
  allowedHere,
} from './messaging/shared'
export { templateBody } from './messaging/whatsapp'
export { signedByMeta, readIncoming, whatsappWebhook } from './messaging/incoming'
export { smsReport, smsIncoming } from './messaging/sms'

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
