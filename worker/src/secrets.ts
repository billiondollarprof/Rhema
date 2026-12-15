/*
 * worker/src/secrets.ts: compare a secret that came with a request with the
 * one we hold, without leaking through timing how much of it matched.
 *
 * Why: index.ts had this for the push secret. The attack review of
 * 2026-12-15 (request 327c) found the SMS callback key and the WhatsApp
 * verify token compared with plain === and a length check, which tells an
 * attacker, a little at a time, how close a guess is. Every secret check in
 * the Worker now uses this one function.
 *
 * Never: compare a secret with ===, or return early on a length difference.
 */

// ===== 1. Same secret or not =====
// Both are hashed first, so they are always the same length, then every byte
// is compared, so the time taken never depends on where they differ.
export async function sameSecret(given: string, expected: string): Promise<boolean> {
  const hash = async (text: string) =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
  const [a, b] = await Promise.all([hash(given), hash(expected)])
  let difference = 0
  for (let i = 0; i < a.length; i++) difference |= a[i] ^ b[i]
  return difference === 0
}
