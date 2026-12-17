// Tests for what the hospital website reads from the app (request 340).
// The database is pretend: `send` records the call and answers like it
// would. Made up words only.
import { describe, expect, it } from 'vitest'
import { websiteContent } from './website'

const ENV = { SUPABASE_URL: 'https://db.test', SUPABASE_KEY: 'public' }
const CONTENT = {
  videos: [{ link: 'https://www.tiktok.com/@x/video/1', title: 'A' }],
  life: [],
  words: [],
}

function ask(origin?: string): Request {
  return new Request('https://app.test/api/website/content', {
    headers: origin ? { Origin: origin } : {},
  })
}

describe('websiteContent', () => {
  it('asks the database door with the publishable key, and passes the answer on', async () => {
    const calls: { url: string; init?: RequestInit }[] = []
    const send = (async (url: string, init?: RequestInit) => {
      calls.push({ url, init })
      return Response.json(CONTENT)
    }) as typeof fetch
    const answer = await websiteContent(ask('https://web.rhemamedical.app'), ENV, send)
    expect(answer.status).toBe(200)
    expect(await answer.json()).toEqual(CONTENT)
    expect(calls[0].url).toBe('https://db.test/rest/v1/rpc/website_content')
    expect((calls[0].init?.headers as Record<string, string>).apikey).toBe('public')
    expect((calls[0].init?.headers as Record<string, string>).Authorization).toBeUndefined()
    expect(answer.headers.get('Cache-Control')).toBe('no-store')
  })

  it('lets only the two hospital websites read it', async () => {
    const send = (async () => Response.json(CONTENT)) as typeof fetch
    const live = await websiteContent(ask('https://web.rhemamedical.app'), ENV, send)
    const testing = await websiteContent(ask('https://web-testing.rhemamedical.app'), ENV, send)
    const other = await websiteContent(ask('https://evil.example'), ENV, send)
    expect(live.headers.get('Access-Control-Allow-Origin')).toBe('https://web.rhemamedical.app')
    expect(testing.headers.get('Access-Control-Allow-Origin')).toBe(
      'https://web-testing.rhemamedical.app',
    )
    expect(other.headers.get('Access-Control-Allow-Origin')).toBeNull()
  })

  it('says not set up without the keys, and unavailable when the database fails', async () => {
    const send = (async () => new Response('no', { status: 500 })) as typeof fetch
    expect((await websiteContent(ask(), {}, send)).status).toBe(503)
    expect((await websiteContent(ask(), ENV, send)).status).toBe(502)
    const broken = (async () => {
      throw new Error('down')
    }) as typeof fetch
    expect((await websiteContent(ask(), ENV, broken)).status).toBe(502)
  })
})
