/*
 * components/shell/screens.ts: the list of screens the app fetches ahead.
 *
 * Why: request 224 ("sometimes it appears as though the new page is
 * loading") and request 283a (2026-12-06): every screen's code is fetched
 * once while the phone is idle, so the first tap opens it at once. Screens
 * added later were missed (Debts, Add to bill, Consult, Sheet, Automations),
 * so screens.test.ts now fails when a new screen is in neither list.
 *
 * Never: leave a new screen out of both lists. Put it in SCREENS_TO_FETCH,
 * or in NOT_FETCHED_AHEAD with the reason.
 */

// ===== 1. Fetched ahead while the phone is idle =====
export const SCREENS_TO_FETCH = [
  '/',
  '/patients/',
  '/patients/register/',
  '/patients/record/',
  '/patients/record/consult/',
  '/patients/record/sheet/',
  '/patients/edit/',
  '/patients/old-file/',
  '/messages/',
  '/notifications/',
  '/history/',
  '/lab/request/',
  '/lab/result/',
  '/lab/tests/',
  '/lab/patient/',
  '/lab/print/',
  '/pharmacy/list/',
  '/pharmacy/prescribe/',
  '/payments/receipt/',
  '/bills/add/',
  '/bills/edit/',
  '/debts/',
  '/announce/',
  '/automations/',
  '/website/',
  '/shifts/',
  '/admin/',
  // Revoked staff, behind the menu (request 310).
  '/admin/revoked/',
]

// ===== 2. Not fetched ahead, on purpose =====
// Each one opens before the app is in use, or is opened by a full page load.
export const NOT_FETCHED_AHEAD: Record<string, string> = {
  '/sign-in/': 'opens before sign in, so nothing is idle yet',
  '/lock/': 'opens before the PIN, and fetches Home itself',
  '/install/': 'the installation guide, opened from a card once',
  '/privacy/': 'a public page, read rarely',
  '/terms/': 'a public page, read rarely',
}
