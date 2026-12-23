/*
 * What the sign in code screen says when something goes wrong.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: say whether an email belongs to somebody.
 */
'use client'

// What the person reads when the PIN locks (request 259).
export const LOCKED_WORDS =
  'The PIN was wrong 5 times. Confirm it is you with a code sent to your email, then choose a new PIN.'

// Turn Supabase's sign in errors into words a person can act on.
export function codeErrorMessage(code: string | undefined, fallback: string): string {
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit') {
    return 'Too many codes were asked for. Wait a minute, then try again.'
  }
  if (code === 'email_address_not_authorized') {
    return 'This email cannot get codes yet. Until the hospital email is connected, only the main hospital address can sign in.'
  }
  // unexpected_failure (or a bare 500): the database refused an email with
  // no waiting invitation.
  if (
    code === 'otp_disabled' ||
    code === 'signup_disabled' ||
    code === 'user_not_found' ||
    code === 'unexpected_failure'
  ) {
    return 'We could not send a code to that email. Check it is the email your administrator invited.'
  }
  // The robot check (Cloudflare Turnstile) did not pass (request 284).
  if (code === 'captcha_failed') {
    return 'The security check did not pass. Try again.'
  }
  if (code === 'otp_expired') {
    return 'That code is wrong or has run out. Ask for a new code.'
  }
  return fallback
}
