/*
 * lib/lab/tell.ts: the Lab tells a patient the results are ready (request
 * 323, 2026-12-15).
 *
 * Why: Anthony: a result ready on a later day goes to the patient by
 * itself; a result ready the same day is left to the lab scientist's
 * button. Only outpatients, never while in the hospital.
 *
 * Never: say a message went when the database did not queue one.
 */
import type { SupabaseClient } from '@supabase/supabase-js'

const SAVE_FAILED = 'That did not save. Check the internet and try again.'

// What the database answered, in plain words.
const TELL_WORDS: Record<string, string> = {
  queued: 'The patient will get a message that the results are ready.',
  already: 'The patient has already been told today.',
  in_hospital: 'The patient is in the hospital. No message is sent.',
  switched_off: 'The "Lab results ready" message is switched off. The admin can switch it on.',
  no_phone: 'There is no phone number on the file.',
  stopped: 'This patient has stopped messages.',
  not_complete: 'The results are not complete yet.',
}

export async function tellResultReady(client: SupabaseClient, requestId: number): Promise<string> {
  const { data, error } = await client.rpc('tell_result_ready', { request: requestId })
  if (error) return SAVE_FAILED
  return TELL_WORDS[data as string] ?? SAVE_FAILED
}
