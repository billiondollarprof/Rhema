/*
 * worker/src/drive.ts: "Connect Google Drive", the first step: off to the
 * StellaXafe connector.
 *
 * Why: Anthony, 2026-11-17 (request 226b): a monthly text backup into the
 * hospital's own Google Drive. Anthony, 2026-12-01: "this Rhema code is
 * supposed to serve other hospitals on their different Cloudflare accounts,
 * which means it's a Cloudflare process that I'll have to be repeating every
 * time." So the Google key no longer lives in the hospital's accounts. It
 * lives once, in the StellaXafe connector (connect.stellaxafe.com), which
 * talks to Google and hands the result back to this app.
 *
 * How:
 *   1. /api/drive/start?code=... : the admin's browser is sent to the
 *      connector with this app's own address and the one time code.
 *   2. The connector sends the admin to Google, then back to Admin, Data in
 *      this app with the scrambled key and the code after a "#" in the
 *      address (the part a browser never sends to any server). The admin's
 *      own page hands them to the database (finish_drive_link), as the
 *      signed in admin (web/app/admin/_parts/DriveCard.tsx).
 *
 * Never: hold a Google key or secret here, or send the admin anywhere but
 * the connector. The connector only returns to addresses StellaXafe has
 * registered, so a hospital is added there (connect/ in stellaxafe-demos,
 * ALLOWED_RETURNS).
 */

export interface DriveEnv {
  // For testing only: another connector's address. Normally unset.
  DRIVE_CONNECTOR?: string
}

export const CONNECTOR = 'https://connect.stellaxafe.com'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

// ===== 1. Off to the connector =====
export function driveStart(request: Request, env: DriveEnv): Response {
  const url = new URL(request.url)
  const code = url.searchParams.get('code') ?? ''
  if (!UUID.test(code)) return Response.redirect(`${url.origin}/admin/?tab=data&drive=expired`, 302)
  const to = new URL('/drive/start', env.DRIVE_CONNECTOR ?? CONNECTOR)
  to.searchParams.set('return', url.origin)
  to.searchParams.set('code', code)
  return Response.redirect(to.toString(), 302)
}
