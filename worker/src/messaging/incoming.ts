/*
 * What patients write to us on WhatsApp.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: read a call that Meta did not sign.
 */
import { sameSecret } from '../secrets'
import { type MessagingEnv, type Send, allowedHere, rpc, worker, ready, WORDS } from './shared'
import { whatsapp, askStopBody, textBody } from './whatsapp'
import { followUp } from './sms'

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
