/*
 * lib/live/useRefresh.ts: keeps a list on the screen fresh (request 364).
 *
 * Why: the payment cards on Home each did this by themselves, and when the
 * first read failed the card waited 30 seconds to try again. For those 30
 * seconds the bills to pay were missing, with nothing to say so
 * (found 2026-12-23).
 *
 * How: reads now, then every 30 seconds, and at once when anything is saved.
 * A read that failed is tried again after 3 seconds, up to 3 times in a row.
 *
 * Never: keep trying quickly for ever. A phone with no internet would spend
 * its battery on it.
 */
import { useEffect } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { onChange } from './changes'

const EVERY = 30_000
const AGAIN = 3_000
const QUICK_TRIES = 3

export function useRefresh(
  client: SupabaseClient,
  // False: this person has no such list, so nothing is read.
  wanted: boolean,
  // Reads the list. Answers false when it could not be read.
  load: () => Promise<boolean>,
) {
  useEffect(() => {
    if (!wanted) return
    let current = true
    let failed = 0
    let again = 0
    const run = async () => {
      if (!current) return
      window.clearTimeout(again)
      const read = await load()
      if (!current) return
      failed = read ? 0 : failed + 1
      window.clearTimeout(again)
      if (failed > 0 && failed <= QUICK_TRIES) again = window.setTimeout(run, AGAIN)
    }
    const first = window.setTimeout(run, 0)
    const timer = window.setInterval(run, EVERY)
    const stopListening = onChange(client, 'records', () => void run())
    return () => {
      current = false
      stopListening()
      window.clearTimeout(first)
      window.clearTimeout(again)
      window.clearInterval(timer)
    }
  }, [client, wanted, load])
}
