/*
 * lib/prices/usePrices.ts: the price list and the prices waiting for the
 * admin, for the two screens that show them (Lab tests, and Admin, Prices).
 *
 * Why: request 363 (2026-12-23). Both screens loaded the same two lists with
 * their own copy of the code, and both opened empty. Now one piece loads
 * them, shows the last ones at once, and keeps them when the internet fails
 * (before, a failed load looked like a hospital with no prices).
 *
 * Never: change a price. The database's set_price does, for an admin.
 */
import { useCallback, useEffect } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { useRemembered } from '@/lib/cache/useRemembered'
import { loadPriceChanges, loadPrices, type Price, type PriceChange } from './prices'

export type PriceLists = { prices: Price[]; changes: PriceChange[] }
export const PRICES_KEY = 'price-lists'

export async function loadPriceLists(client: SupabaseClient): Promise<PriceLists | null> {
  const [prices, changes] = await Promise.all([loadPrices(client), loadPriceChanges(client)])
  return prices ? { prices, changes: changes ?? [] } : null
}

// lists is null until the first load has answered.
export function usePrices(client: SupabaseClient | null, staffId: string | undefined) {
  const [lists, setLists] = useRemembered<PriceLists | null>(staffId, PRICES_KEY, null)
  const reload = useCallback(async () => {
    if (!client) return
    const found = await loadPriceLists(client)
    if (found) setLists(found)
  }, [client, setLists])
  useEffect(() => {
    const timer = window.setTimeout(() => void reload(), 0)
    return () => window.clearTimeout(timer)
  }, [reload])
  return { lists, reload }
}
