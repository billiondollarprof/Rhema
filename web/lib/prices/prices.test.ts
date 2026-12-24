// prices.test.ts: an amount follows its item, unless somebody typed it (367).
import { describe, expect, it } from 'vitest'
import { amountFor, suggestion } from './prices'
import { changedLine, picked } from '@/components/orders/bill/useBillPrices'

describe('amountFor', () => {
  it("replaces the old item's price with the new one's", () => {
    expect(amountFor('500', 500, 900)).toBe('900')
    expect(amountFor('1,500', 1500, 900)).toBe('900')
  })
  it('empties it when the new item has no price', () => {
    expect(amountFor('500', 500, undefined)).toBe('')
  })
  it('fills an empty box, and keeps what somebody typed', () => {
    expect(amountFor('', undefined, 900)).toBe('900')
    expect(amountFor('700', 500, 900)).toBe('700')
    expect(amountFor('700', undefined, undefined)).toBe('700')
  })
})

describe('suggestion', () => {
  it('takes the standard price, then one waiting, then the last used', () => {
    expect(suggestion(500, 600, 700)).toEqual({ price: 500, note: 'Standard price' })
    expect(suggestion(undefined, 600, 700).price).toBe(600)
    expect(suggestion(undefined, undefined, 700)).toEqual({ price: 700, note: 'Last price used' })
    expect(suggestion(undefined, undefined, undefined)).toEqual({})
  })
})

describe('a bill line', () => {
  const prices: Record<string, number> = { 'Made up A': 500, 'Made up B': 900 }
  const priceFor = (item: string) => prices[item]
  const line = { key: 1, kind: 'others' as const, item: 'Made up A', amount: '500' }
  it('takes the price of the new name', () => {
    expect(changedLine(line, picked('Made up B'), priceFor).amount).toBe('900')
    expect(changedLine(line, picked('Made up C'), priceFor).amount).toBe('')
  })
  it('keeps a typed amount, and one typed in the same change', () => {
    expect(changedLine({ ...line, amount: '650' }, picked('Made up B'), priceFor).amount).toBe(
      '650',
    )
    expect(changedLine(line, { amount: '20' }, priceFor).amount).toBe('20')
  })
})
