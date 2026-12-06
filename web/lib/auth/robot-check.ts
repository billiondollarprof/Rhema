/*
 * lib/auth/robot-check.ts: Cloudflare Turnstile, the robot check before an
 * email code is sent.
 *
 * Why: request 284 (2026-12-06). Somebody who knows a staff email could ask
 * for codes again and again and use up the 100 emails a day, so real staff
 * could not sign in. With Turnstile switched on in Supabase, a code is only
 * sent when the request carries a pass from Cloudflare's robot check. Most
 * people never see it; a doubtful visitor gets one tick box.
 *
 * How: the site key (public, like the Supabase publishable key) is baked in
 * at build time. No key: no check, and sign in works as before, so this can
 * go live before Supabase asks for it. The secret key lives only in
 * Supabase's Auth settings, never here.
 *
 * Never: switch Turnstile on in Supabase for a site whose build has no site
 * key. Every code request would be refused and nobody could sign in.
 */

// ===== 1. The setting =====
export const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? ''
const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

// The small part of Cloudflare's script this file uses.
type Turnstile = {
  render: (
    box: HTMLElement,
    options: {
      sitekey: string
      appearance: 'interaction-only'
      callback: (token: string) => void
      'error-callback': () => void
      'expired-callback': () => void
    },
  ) => string
  remove: (id: string) => void
}
declare global {
  interface Window {
    turnstile?: Turnstile
  }
}

// ===== 2. Load Cloudflare's script once =====
let loading: Promise<Turnstile> | null = null
function loadScript(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  if (loading) return loading
  loading = new Promise((resolve, reject) => {
    const tag = document.createElement('script')
    tag.src = SCRIPT
    tag.async = true
    tag.onload = () =>
      window.turnstile ? resolve(window.turnstile) : reject(new Error('no turnstile'))
    tag.onerror = () => {
      loading = null
      reject(new Error('turnstile did not load'))
    }
    document.head.appendChild(tag)
  })
  return loading
}

// ===== 3. Get a pass for one code request =====
// Returns undefined when this build has no site key (no check at all).
// Throws when the check could not be done, so the screen can say so.
export async function robotPass(): Promise<string | undefined> {
  if (!TURNSTILE_SITE_KEY) return undefined
  const turnstile = await loadScript()
  // A box in the middle of the screen. Empty and invisible unless
  // Cloudflare decides to ask for a tick.
  const box = document.createElement('div')
  box.setAttribute(
    'style',
    'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:99999',
  )
  document.body.appendChild(box)
  try {
    return await new Promise<string>((resolve, reject) => {
      const id = turnstile.render(box, {
        sitekey: TURNSTILE_SITE_KEY,
        appearance: 'interaction-only',
        callback: (token) => {
          turnstile.remove(id)
          resolve(token)
        },
        'error-callback': () => reject(new Error('robot check failed')),
        'expired-callback': () => reject(new Error('robot check expired')),
      })
    })
  } finally {
    box.remove()
  }
}
