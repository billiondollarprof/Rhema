/*
 * worker/src/website.ts: what the hospital website shows from the app
 * (request 340).
 *
 * Why: the website (web.rhemamedical.app) is plain files on the same
 * Cloudflare account. It asks this address for the video links and the
 * written testimonials an admin published in the app's Website screen, so
 * a change in the app shows on the website at once.
 *
 * Never: answer with anything but what website_content gives (links,
 * titles, shown names and words, all published with written permission).
 * Never a patient, never who added it. Never log what it answers.
 */

// ===== 1. What this part is given =====
export interface WebsiteEnv {
  SUPABASE_URL?: string
  // The publishable key: the database's anon door, which reaches only
  // public.website_content.
  SUPABASE_KEY?: string
}

type Send = typeof fetch

// ===== 2. Which websites may read it =====
// The live website and the testing one. Any other page gets no CORS
// header, so a browser there cannot read the answer.
export const WEBSITE_ORIGINS = [
  'https://web.rhemamedical.app',
  'https://web-testing.rhemamedical.app',
]

function corsFor(request: Request): Record<string, string> {
  const origin = request.headers.get('Origin') ?? ''
  if (!WEBSITE_ORIGINS.includes(origin)) return {}
  return { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' }
}

// ===== 3. The answer =====
// GET: { videos, life, words }. No caching, so a change shows at once.
export async function websiteContent(
  request: Request,
  env: WebsiteEnv,
  send: Send = fetch,
): Promise<Response> {
  const headers = { ...corsFor(request), 'Cache-Control': 'no-store' }
  if (!env.SUPABASE_URL || !env.SUPABASE_KEY)
    return Response.json({ error: 'not_set_up' }, { status: 503, headers })
  try {
    const response = await send(`${env.SUPABASE_URL}/rest/v1/rpc/website_content`, {
      method: 'POST',
      headers: { apikey: env.SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: '{}',
    })
    if (!response.ok) return Response.json({ error: 'unavailable' }, { status: 502, headers })
    const content = (await response.json()) as unknown
    return Response.json(content, { headers })
  } catch {
    return Response.json({ error: 'unavailable' }, { status: 502, headers })
  }
}
