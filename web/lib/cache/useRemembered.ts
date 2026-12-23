/*
 * lib/cache/useRemembered.ts: like useState, but it starts with what this
 * person last loaded, and keeps every new value for next time.
 *
 * Why: request 363 (Anthony, 2026-12-23): "every screen is instantly
 * populated on click". A screen that uses this shows its last list at once,
 * then loads a fresh copy as usual. lib/warm/warm.ts fills the same keys
 * ahead, so the first tap is instant too.
 *
 * Never: use it for a medical record or anything whose reading is written in
 * the activity log and nobody opened, or keep anything on the disk (it uses
 * lib/cache/memory, which sign out empties).
 */
import { useCallback, useState } from 'react'
import { recall, remember } from './memory'

export function useRemembered<T>(
  staffId: string | undefined,
  key: string,
  empty: T,
): [T, (next: T) => void] {
  const [value, setValue] = useState<T>(() => recall<T>(staffId, key) ?? empty)
  const keep = useCallback(
    (next: T) => {
      if (staffId) remember(staffId, key, next)
      setValue(next)
    },
    [staffId, key],
  )
  return [value, keep]
}
