/*
 * components/orders/bill/useBillPrices.ts: what a bill's line can be for, and
 * the amount that fills in for its name.
 *
 * Why: Add a bill and Update bill (request 365) offer the same choices.
 * Never: save a price. A bill's price becomes standard only by an admin.
 */
'use client'

import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { BILL_KINDS, billKindWords, type BillKind } from '@/lib/bills/bills'
import {
  amountFor,
  loadMyPrices,
  loadPrices,
  myPriceOf,
  priceKey,
  priceOf,
  type MyPrice,
  type Price,
} from '@/lib/prices/prices'
import type { Line } from './AutoLine'

// ===== 1. The standard prices and this person's last prices =====
export function useBillPrices(client: SupabaseClient) {
  const [list, setList] = useState<Price[]>([])
  const [mine, setMine] = useState<MyPrice[]>([])
  useEffect(() => {
    let current = true
    void Promise.all([loadMyPrices(client), loadPrices(client)]).then(([own, standard]) => {
      if (!current) return
      setMine(own)
      setList(standard ?? [])
    })
    return () => {
      current = false
    }
  }, [client])
  // The standard price first, else this person's last price.
  const priceFor = (item: string) =>
    priceOf(list, 'procedure', item) ?? myPriceOf(mine, 'procedure', priceKey(item))

  // What a line can be for: the kinds, then every name used before (a
  // standard price, or this person's own), then Other.
  const kindWords = new Set(BILL_KINDS.map((one) => one.words.toLowerCase()))
  const usedNames: string[] = []
  for (const name of [
    ...list.filter((price) => price.kind === 'procedure').map((price) => price.item),
    // Own prices are kept in small letters: a capital first, to read well.
    ...mine
      .filter((price) => price.kind === 'procedure')
      .map((price) => price.item.charAt(0).toUpperCase() + price.item.slice(1)),
  ]) {
    const seen = usedNames.some((one) => one.toLowerCase() === name.toLowerCase())
    if (!seen && !kindWords.has(name.toLowerCase())) usedNames.push(name)
  }
  const choices = [
    ...BILL_KINDS.filter((one) => one.kind !== 'others').map((one) => ({
      value: one.kind as string,
      label: one.words,
    })),
    ...usedNames.map((name) => ({ value: name, label: name, group: 'Used before' })),
  ]
  return { list, priceFor, choices }
}

// ===== 2. The box "What for" =====
const isKind = (value: string) => BILL_KINDS.some((one) => one.kind === value)

// It shows the kind; for Others, or a kind no longer offered, the name.
export const boxValue = (line: Line) =>
  line.kind && (line.kind === 'others' || !isKind(line.kind)) ? line.item || 'Others' : line.kind

// A kind, or a name: a name is an Others line with that name.
export const picked = (value: string): Partial<Line> =>
  isKind(value) ? { kind: value as BillKind } : { kind: 'others', item: value }

// ===== 3. A line after a change =====
export function changedLine(
  line: Line,
  part: Partial<Omit<Line, 'key'>>,
  priceFor: (item: string) => number | undefined,
): Line {
  const next = { ...line, ...part }
  // A kind picked: its name fills in, unless a name was typed already or
  // comes with it (a name chosen or typed with Other).
  if (part.kind !== undefined && part.item === undefined) {
    const before = line.kind ? billKindWords(line.kind) : ''
    if (!line.item.trim() || line.item === before) {
      next.item = part.kind === 'others' ? '' : billKindWords(part.kind as BillKind)
    }
  }
  // The amount follows the name, unless one was typed.
  if (part.amount === undefined && next.item !== line.item) {
    const known = (item: string) => (item.trim() ? priceFor(item) : undefined)
    next.amount = amountFor(line.amount, known(line.item), known(next.item))
  }
  return next
}
