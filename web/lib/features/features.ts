/*
 * lib/features/features.ts: the hospital's on/off switches, read by the
 * screens (request 354, 2026-12-21). The first switch is "immunisation".
 *
 * Why: Anthony, 2026-12-21: "if the immunization reminder is turned on, then
 * the parts... turn on. If it's switched off, it stays off... the hospital
 * that needs it will have it switched on." The parts are built in full; this
 * decides whether they show.
 *
 * Hiding a part on a screen is only the polite half. The database refuses
 * the vaccine doors itself while the switch is off.
 *
 * Never: treat "could not read it" as on. Unknown means off.
 */
import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'

// ===== 1. Read and change =====
export async function loadFeature(client: SupabaseClient, key: string): Promise<boolean> {
  const { data, error } = await client
    .from('feature_switches')
    .select('switched_on')
    .eq('key', key)
    .maybeSingle()
  return !error && data?.switched_on === true
}

// Answers null when it saved, or the words to show.
export async function setFeature(
  client: SupabaseClient,
  key: string,
  on: boolean,
): Promise<string | null> {
  const { error } = await client.rpc('set_feature', { switch_key: key, turn_on: on })
  return error ? error.message : null
}

// ===== 2. For a screen =====
// null while it is being read (show nothing yet), then true or false.
// "change" reads it again, after the admin flips it.
export function useFeature(client: SupabaseClient | null, key: string) {
  const [on, setOn] = useState<boolean | null>(null)
  const read = useCallback(async () => {
    if (client) setOn(await loadFeature(client, key))
  }, [client, key])
  useEffect(() => {
    const first = window.setTimeout(() => void read(), 0)
    return () => window.clearTimeout(first)
  }, [read])
  return { on, change: read }
}

// The two vaccine messages belong to Immunisation.
export const IMMUNISATION_MESSAGES = ['vaccine_tomorrow', 'vaccine_missed']
