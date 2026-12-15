/*
 * worker/src/errors.test.ts: proves the Worker logs only a cleaned note,
 * and refuses notes from other sites, too big or the wrong shape (request 291).
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { handleApi } from './index'

function send(body: string, origin = 'https://rhemamedical.app') {
  return handleApi(
    new Request('https://rhemamedical.app/api/errors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body,
    }),
  )
}

afterEach(() => vi.restoreAllMocks())

describe('/api/errors', () => {
  it('refuses a note with no site named, or a site that is not an address (request 327c)', async () => {
    const none = await handleApi(
      new Request('https://rhemamedical.app/api/errors', {
        method: 'POST',
        body: '{"message":"x"}',
      }),
    )
    expect(none.status).toBe(403)
    const nullSite = await send('{"message":"x"}', 'null')
    expect(nullSite.status).toBe(403)
  })

  it('logs one cleaned line and answers 204', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined)
    const response = await send(
      JSON.stringify({
        screen: '/patients/record/?p=4821',
        message: 'TypeError: no row for ada@example.com 08031234567',
        where: ['/_next/static/chunks/main-abc.js:4:12345', 'https://evil.example/x.js:1:1'],
        build: 'da28609be9b29ea876a5c69223c66b176944d063',
        browser: 'Chrome Android',
        extra: 'a name that must never be logged',
      }),
    )
    expect(response.status).toBe(204)
    expect(log).toHaveBeenCalledTimes(1)
    const line = JSON.parse(log.mock.calls[0][0] as string)
    expect(line).toEqual({
      type: 'client_error',
      screen: '/patients/record/',
      message: 'TypeError: no row for [email] [n]',
      where: ['/_next/static/chunks/main-abc.js:4:12345'],
      build: 'da28609be9b29ea876a5c69223c66b176944d063',
      browser: 'Chrome Android',
    })
  })

  it('refuses a note from another site', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined)
    expect((await send('{"message":"x"}', 'https://evil.example')).status).toBe(403)
    expect(log).not.toHaveBeenCalled()
  })

  it('refuses a note that is too big or not a note', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined)
    expect((await send(JSON.stringify({ message: 'x'.repeat(5000) }))).status).toBe(413)
    expect((await send('not json')).status).toBe(400)
    expect((await send('{"screen":"/"}')).status).toBe(400)
    expect(log).not.toHaveBeenCalled()
  })
})
