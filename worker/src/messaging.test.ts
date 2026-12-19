// Tests for messages to patients (request 317). The database, WhatsApp and
// the SMS company are pretend: `send` records every call and answers like
// they would. Made up people and numbers only.
import { describe, expect, it } from 'vitest'
import {
  allowedHere,
  answerPatient,
  dayWords,
  readIncoming,
  runMessages,
  runNowOnTesting,
  sendOne,
  signedByMeta,
  smsReport,
  smsWords,
  templateBody,
  whatsappWebhook,
  WORDS,
  type Claimed,
  type MessagingEnv,
} from './messaging'

const ENV: MessagingEnv = {
  SUPABASE_URL: 'https://db.test',
  SUPABASE_KEY: 'public',
  PUSH_SECRET: 'shared-secret-made-up-0123456789',
  WHATSAPP_TOKEN: 'wa-token',
  WHATSAPP_PHONE_ID: '111',
  WHATSAPP_APP_SECRET: 'app-secret',
  WHATSAPP_VERIFY_TOKEN: 'check-word',
  SMS_API_KEY: 'sms-key',
  SMS_USERNAME: 'rhema',
  SMS_SENDER: 'RHEMA',
  SMS_CALLBACK_KEY: 'callback-key-made-up',
}
const TOKEN = 'a'.repeat(40)

const BIRTHDAY: Claimed = {
  id: 5,
  channel: 'whatsapp',
  to: '2348030008505',
  name: 'Ada',
  about_on: '2026-12-15',
  kind: 'appointment_tomorrow',
  template: 'rhema_appointment_tomorrow_first',
  sms_text:
    'RHEMA Medical Center: Dear {name}, your appointment with the doctor is tomorrow, {date}.',
  first_message: true,
}

type Call = { url: string; body: string; headers: Record<string, string> }

// A pretend world. `db` answers each database door by name; WhatsApp and
// the SMS company answer ok unless told otherwise.
function pretend(
  db: Record<string, (args: Record<string, unknown>) => unknown>,
  opts: { whatsappOk?: boolean; smsOk?: boolean } = {},
) {
  const calls: Call[] = []
  const send = (async (url: string, init?: RequestInit) => {
    const body = String(init?.body ?? '')
    calls.push({ url, body, headers: (init?.headers ?? {}) as Record<string, string> })
    if (url.startsWith('https://db.test/rest/v1/rpc/')) {
      const name = url.split('/').pop() ?? ''
      const answer = db[name] ? db[name](JSON.parse(body)) : null
      return Response.json(answer)
    }
    if (url.includes('graph.facebook.com')) {
      return opts.whatsappOk === false
        ? Response.json({ error: { code: 131026 } }, { status: 400 })
        : Response.json({ messages: [{ id: `wamid.${calls.length}` }] })
    }
    if (url.includes('africastalking')) {
      return Response.json({
        SMSMessageData: {
          Recipients: [
            { status: opts.smsOk === false ? 'InvalidPhoneNumber' : 'Success', messageId: 'ATX1' },
          ],
        },
      })
    }
    return new Response('?', { status: 404 })
  }) as typeof fetch
  const to = (part: string) => calls.filter((c) => c.url.includes(part))
  return { send, calls, to }
}

async function sign(raw: string, secret = 'app-secret'): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(raw)))
  return 'sha256=' + Array.from(mac, (b) => b.toString(16).padStart(2, '0')).join('')
}

async function metaCall(payload: unknown, signature?: string) {
  const raw = JSON.stringify(payload)
  return new Request('https://rhemamedical.app/api/whatsapp/webhook', {
    method: 'POST',
    headers: { 'X-Hub-Signature-256': signature ?? (await sign(raw)) },
    body: raw,
  })
}

const ours = (value: Record<string, unknown>) => ({
  entry: [{ changes: [{ value: { metadata: { phone_number_id: '111' }, ...value } }] }],
})

describe('the words', () => {
  it('fills the name and the date, adds the first-message note and how to stop', () => {
    const words = smsWords(BIRTHDAY)
    expect(words).toContain('Dear Ada')
    expect(words).toContain('Tuesday 15 December')
    expect(words).toContain('No adverts.')
    expect(words.endsWith('To stop these messages, tell our front desk.')).toBe(true)
    expect(smsWords({ ...BIRTHDAY, first_message: false })).not.toContain('No adverts')
  })

  it('writes a day the way people say it', () => {
    expect(dayWords('2026-12-25')).toBe('Friday 25 December')
  })

  it('puts the date only in a day before reminder, and sends no buttons (the templates have none)', () => {
    const tomorrow = JSON.stringify(templateBody(BIRTHDAY))
    expect(tomorrow).toContain('Tuesday 15 December')
    expect(tomorrow).not.toContain('quick_reply')
    expect(tomorrow).not.toContain('like:5')
    const today = JSON.stringify(templateBody({ ...BIRTHDAY, kind: 'appointment_today' }))
    expect(today).not.toContain('December')
  })

  it('puts the date in the baby vaccine messages, but not in lab results ready', () => {
    for (const kind of ['vaccine_tomorrow', 'vaccine_missed']) {
      expect(JSON.stringify(templateBody({ ...BIRTHDAY, kind }))).toContain('Tuesday 15 December')
    }
    expect(JSON.stringify(templateBody({ ...BIRTHDAY, kind: 'lab_ready' }))).not.toContain(
      'December',
    )
  })

  it('reads a quick reply, a button answer and a photo', () => {
    expect(
      readIncoming({ type: 'button', button: { payload: 'dislike:5', text: '👎' } }).button,
    ).toBe('dislike')
    expect(
      readIncoming({ type: 'interactive', interactive: { button_reply: { id: 'stop' } } }).button,
    ).toBe('stop')
    expect(readIncoming({ type: 'image' }).words).toBe('(sent a photo)')
  })
})

describe('the testing site', () => {
  it('messages only the listed numbers when a list is set', () => {
    expect(allowedHere({}, '2348030008505')).toBe(true)
    expect(allowedHere({ MESSAGES_ONLY_TO: '2348000000001' }, '2348030008505')).toBe(false)
    expect(allowedHere({ MESSAGES_ONLY_TO: '2348000000001, 2348030008505' }, '2348030008505')).toBe(
      true,
    )
  })

  it('matches a number on the testing list however it was written', () => {
    for (const list of [
      '08030008505',
      '+234 803 000 8505',
      '0803 000 8505',
      '07011112222\n08030008505',
      '07011112222; 2348030008505',
    ])
      expect(allowedHere({ MESSAGES_ONLY_TO: list }, '2348030008505')).toBe(true)
    expect(allowedHere({ MESSAGES_ONLY_TO: '08030008506' }, '2348030008505')).toBe(false)
  })

  it('never calls WhatsApp or the SMS company for a number not on the list', async () => {
    const world = pretend({
      messenger_sent: (a) =>
        a.accepted ? { result: 'sent' } : { result: 'send_sms', ...BIRTHDAY },
    })
    await sendOne({ ...ENV, MESSAGES_ONLY_TO: '2348000000001' }, world.send, BIRTHDAY)
    expect(world.to('graph.facebook.com')).toHaveLength(0)
    expect(world.to('africastalking')).toHaveLength(0)
  })

  it('on the testing site, says why a message was not reached; on live, counts only', async () => {
    const tables = {
      messenger_sent: (a: Record<string, unknown>) =>
        a.accepted
          ? { result: 'sent' }
          : String(a.provider_id ?? a.error).startsWith('SMS')
            ? { result: 'not_reached' }
            : { result: 'send_sms', ...BIRTHDAY },
    }
    const testing = pretend(tables, { whatsappOk: false, smsOk: false })
    const why = await sendOne({ ...ENV, MESSAGES_ONLY_TO: '2348030008505' }, testing.send, BIRTHDAY)
    expect(why).toBe('not_reached (WhatsApp 131026; SMS InvalidPhoneNumber)')
    const live = pretend(tables, { whatsappOk: false, smsOk: false })
    expect(await sendOne(ENV, live.send, BIRTHDAY)).toBe('not_reached')
  })
})

describe('sending one message', () => {
  it('sends on WhatsApp and tells the database the number WhatsApp gave', async () => {
    const world = pretend({ messenger_sent: () => ({ result: 'sent' }) })
    expect(await sendOne(ENV, world.send, BIRTHDAY)).toBe('sent')
    const told = JSON.parse(world.to('rpc/messenger_sent')[0].body)
    expect(told).toMatchObject({ queue_id: 5, accepted: true, secret: ENV.PUSH_SECRET })
    expect(world.to('africastalking')).toHaveLength(0)
  })

  it('goes by SMS when WhatsApp refuses, once', async () => {
    const world = pretend(
      {
        messenger_sent: (a) =>
          a.provider_id === 'ATX1' ? { result: 'sms_sent' } : { result: 'send_sms', ...BIRTHDAY },
      },
      { whatsappOk: false },
    )
    expect(await sendOne(ENV, world.send, BIRTHDAY)).toBe('sms_sent')
    expect(world.to('africastalking')).toHaveLength(1)
    expect(world.to('africastalking')[0].body).toContain('to=%2B2348030008505')
  })

  it('sends an SMS-only kind straight by SMS', async () => {
    const world = pretend({ messenger_sent: () => ({ result: 'sms_sent' }) })
    await sendOne(ENV, world.send, { ...BIRTHDAY, channel: 'sms' })
    expect(world.to('graph.facebook.com')).toHaveLength(0)
    expect(world.to('africastalking')).toHaveLength(1)
  })
})

describe('the timer', () => {
  it('sends nothing at night', async () => {
    const world = pretend({})
    expect(await runMessages(ENV, new Date('2026-12-14T22:17:00Z'), world.send)).toContain('night')
    expect(world.calls).toHaveLength(0)
  })

  it('on the testing site, sends at night too (only to the testing list)', async () => {
    const world = pretend({})
    const result = await runMessages(
      { ...ENV, MESSAGES_ONLY_TO: '2348030008505' },
      new Date('2026-12-14T22:17:00Z'),
      world.send,
    )
    expect(result).not.toContain('night')
  })

  it('fills the queue, then sends until nothing is waiting', async () => {
    let left = 2
    const world = pretend({
      messenger_queue_today: () => 2,
      messenger_claim: () => (left-- > 0 ? { ...BIRTHDAY, id: 10 + left } : null),
      messenger_sent: () => ({ result: 'sent' }),
    })
    const line = await runMessages(ENV, new Date('2026-12-14T07:17:00Z'), world.send)
    expect(line).toBe('Messages: 2 queued, 2 sent.')
    expect(world.to('graph.facebook.com')).toHaveLength(2)
  })

  it('does nothing until it is set up', async () => {
    const world = pretend({})
    expect(await runMessages({}, new Date('2026-12-14T07:17:00Z'), world.send)).toContain(
      'not set up',
    )
    expect(world.calls).toHaveLength(0)
  })
})

describe("Meta's webhook", () => {
  it('answers the set up check only with the right check word', async () => {
    const good = new Request(
      'https://x/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=check-word&hub.challenge=42',
    )
    expect(await (await whatsappWebhook(good, ENV)).text()).toBe('42')
    const bad = new Request(
      'https://x/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=no&hub.challenge=42',
    )
    expect((await whatsappWebhook(bad, ENV)).status).toBe(403)
  })

  it('refuses a call Meta did not sign', async () => {
    const world = pretend({})
    const response = await whatsappWebhook(
      await metaCall(ours({}), 'sha256=' + '0'.repeat(64)),
      ENV,
      world.send,
    )
    expect(response.status).toBe(401)
    expect(world.calls).toHaveLength(0)
  })

  it('ignores news for the other business on the shared account', async () => {
    const world = pretend({})
    const other = {
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: '999' },
                statuses: [{ id: 'w', status: 'failed' }],
              },
            },
          ],
        },
      ],
    }
    expect((await whatsappWebhook(await metaCall(other), ENV, world.send)).status).toBe(200)
    expect(world.calls).toHaveLength(0)
  })

  it('sends the SMS at once when WhatsApp says failed', async () => {
    const world = pretend({
      messenger_whatsapp_status: () => ({ result: 'send_sms', ...BIRTHDAY }),
      messenger_sent: () => ({ result: 'sms_sent' }),
    })
    const call = await metaCall(
      ours({ statuses: [{ id: 'wamid.X', status: 'failed', errors: [{ code: 131026 }] }] }),
    )
    expect((await whatsappWebhook(call, ENV, world.send)).status).toBe(200)
    expect(JSON.parse(world.to('rpc/messenger_whatsapp_status')[0].body)).toMatchObject({
      provider_id: 'wamid.X',
      news: 'failed',
      error: '131026',
    })
    expect(world.to('africastalking')).toHaveLength(1)
  })

  it('answers a thumbs down with "stop or keep?" and keeps that answer', async () => {
    const world = pretend({
      messenger_incoming: () => ({ reply: 'ask_stop', to: '2348030008505' }),
      messenger_auto_reply: () => 'done',
    })
    const call = await metaCall(
      ours({
        messages: [
          {
            from: '2348030008505',
            id: 'in.1',
            type: 'button',
            button: { payload: 'dislike:5' },
            context: { id: 'wamid.A' },
          },
        ],
      }),
    )
    await whatsappWebhook(call, ENV, world.send)
    expect(JSON.parse(world.to('rpc/messenger_incoming')[0].body)).toMatchObject({
      button: 'dislike',
      answers_provider_id: 'wamid.A',
    })
    const sent = world.to('graph.facebook.com')[0].body
    expect(sent).toContain(WORDS.askStop)
    expect(sent).toContain('"id":"stop"')
    expect(JSON.parse(world.to('rpc/messenger_auto_reply')[0].body).words).toBe(WORDS.askStop)
  })

  it('checks a signature against the right secret only', async () => {
    const raw = '{"a":1}'
    expect(await signedByMeta(raw, await sign(raw), 'app-secret')).toBe(true)
    expect(await signedByMeta(raw, await sign(raw, 'other'), 'app-secret')).toBe(false)
    expect(await signedByMeta(raw, null, 'app-secret')).toBe(false)
  })
})

describe('the SMS company', () => {
  it('refuses a report without our key', async () => {
    const world = pretend({})
    const request = new Request('https://x/api/sms/report?key=wrong', {
      method: 'POST',
      body: 'id=ATX1&status=Failed',
    })
    expect((await smsReport(request, ENV, world.send)).status).toBe(401)
    expect(world.calls).toHaveLength(0)
  })

  it('passes on a final report and ignores the in between ones', async () => {
    const world = pretend({ messenger_sms_status: () => 'done' })
    const url = 'https://x/api/sms/report?key=callback-key-made-up'
    await smsReport(
      new Request(url, { method: 'POST', body: 'id=ATX1&status=Buffered' }),
      ENV,
      world.send,
    )
    await smsReport(
      new Request(url, { method: 'POST', body: 'id=ATX1&status=Success' }),
      ENV,
      world.send,
    )
    expect(world.to('rpc/messenger_sms_status')).toHaveLength(1)
    expect(JSON.parse(world.to('rpc/messenger_sms_status')[0].body).delivered).toBe(true)
  })
})

describe('the admin answers a patient', () => {
  const ask = (
    body: unknown,
    headers: Record<string, string> = { Authorization: `Bearer ${TOKEN}` },
  ) =>
    new Request('https://x/api/messages/answer', {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    })

  it('needs a signed in person', async () => {
    expect((await answerPatient(ask({ phone: '08030008505', words: 'Hi' }, {}), ENV)).status).toBe(
      401,
    )
  })

  it('passes on "too late to answer" without sending anything', async () => {
    const world = pretend({ messages_answer_start: () => ({ result: 'window_closed' }) })
    const answer = await (
      await answerPatient(ask({ phone: '08030008505', words: 'Hi' }), ENV, world.send)
    ).json()
    expect(answer).toEqual({ result: 'window_closed' })
    expect(world.to('graph.facebook.com')).toHaveLength(0)
  })

  it('sends as the admin and records it', async () => {
    const world = pretend({
      messages_answer_start: () => ({ result: 'send', id: 9, to: '2348030008505' }),
      messages_answer_result: () => 'done',
    })
    const answer = await (
      await answerPatient(ask({ phone: '08030008505', words: 'Yes, Friday' }), ENV, world.send)
    ).json()
    expect(answer).toEqual({ result: 'sent' })
    expect(world.to('rpc/messages_answer_start')[0].headers.Authorization).toBe(`Bearer ${TOKEN}`)
    expect(JSON.parse(world.to('rpc/messages_answer_result')[0].body).provider_id).toMatch(
      /^wamid\./,
    )
  })
})

describe('testing only: send the waiting messages now (request 337)', () => {
  const TESTING: MessagingEnv = { ...ENV, MESSAGES_ONLY_TO: '2348030008505' }
  const DAY = new Date('2026-12-16T10:17:00Z')
  const press = (headers: Record<string, string> = { Authorization: `Bearer ${TOKEN}` }) =>
    new Request('https://x/api/messages/run-now', { method: 'POST', headers })

  it('does not exist on the live site', async () => {
    const world = pretend({})
    const get = new Request('https://x/api/messages/run-now')
    expect((await runNowOnTesting(get, ENV, world.send, DAY)).status).toBe(404)
    expect((await runNowOnTesting(press(), ENV, world.send, DAY)).status).toBe(404)
    expect(world.calls).toHaveLength(0)
  })

  it('tells the testing screen it is offered', async () => {
    const get = new Request('https://x/api/messages/run-now')
    expect(await (await runNowOnTesting(get, TESTING)).json()).toEqual({ testing: true })
  })

  it('needs a signed in person', async () => {
    const world = pretend({})
    expect((await runNowOnTesting(press({}), TESTING, world.send, DAY)).status).toBe(401)
    expect(world.calls).toHaveLength(0)
  })

  it('refuses anybody the database does not see as the admin, and sends nothing', async () => {
    const calls: string[] = []
    const send = (async (url: string) => {
      calls.push(url)
      return new Response('{}', { status: 403 })
    }) as typeof fetch
    const answer = await runNowOnTesting(press(), TESTING, send, DAY)
    expect(answer.status).toBe(403)
    expect(calls.filter((url) => !url.includes('rpc/messages_summary'))).toHaveLength(0)
  })

  it('runs the timer once for the admin, to the allowed numbers only', async () => {
    let left = 2
    const world = pretend({
      messages_summary: () => [],
      messenger_queue_today: () => 0,
      messenger_claim: () =>
        left-- > 0
          ? { ...BIRTHDAY, id: 20 + left, to: left ? '2348030008505' : '2348039999999' }
          : null,
      messenger_sent: () => ({ result: 'sent' }),
    })
    const answer = (await (await runNowOnTesting(press(), TESTING, world.send, DAY)).json()) as {
      result: string
    }
    expect(answer.result).toMatch(/^Messages: 0 queued/)
    expect(world.to('rpc/messages_summary')[0].headers.Authorization).toBe(`Bearer ${TOKEN}`)
    // Only the number on the list reaches WhatsApp.
    expect(world.to('graph.facebook.com')).toHaveLength(1)
    expect(world.to('graph.facebook.com')[0].body).toContain('2348030008505')
  })
})
