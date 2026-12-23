/*
 * Sending by WhatsApp.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: send to a number that is not allowed on testing.
 */
import {
  type MessagingEnv,
  type Send,
  type Sent,
  GRAPH,
  type Claimed,
  WITH_DATE,
  dayWords,
  WORDS,
} from './shared'

export async function whatsapp(env: MessagingEnv, send: Send, body: unknown): Promise<Sent> {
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

export function textBody(to: string, words: string): unknown {
  return { messaging_product: 'whatsapp', to, type: 'text', text: { body: words } }
}

export function askStopBody(to: string): unknown {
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
