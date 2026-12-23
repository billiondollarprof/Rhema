/*
 * Sending by SMS, and what the SMS company tells us back.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: answer a caller without the callback key.
 */
import { sameSecret } from '../secrets'
import {
  type MessagingEnv,
  type Send,
  type Sent,
  SMS_URL,
  type Claimed,
  allowedHere,
  smsWords,
  rpc,
  worker,
  ready,
} from './shared'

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
export async function sendSms(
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

// After the database turned a WhatsApp failure into an SMS.
export async function followUp(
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
