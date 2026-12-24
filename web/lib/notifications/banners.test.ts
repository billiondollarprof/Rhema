// banners.test.ts: a banner for each new thing, and only for new things
// (request 365).
import { describe, expect, it } from 'vitest'
import { bannersNow, closeBanner, hearNotices } from './banners'
import { bubbleOf } from './seen'
import type { Notice } from './notifications'

const bills = (...ids: number[]): Notice[] => [
  {
    key: 'pay-bills',
    count: ids.length,
    words: '',
    items: ids.map((id) => ({
      key: `bill-${id}`,
      title: 'Amina Bello · RMC-000001',
      detail: null,
      time: '',
      action: { label: 'Take payment', href: '/#bills' },
    })),
  },
]
const none = new Set<string>()
const keys = () => bannersNow().map((one) => one.key)

describe('banners', () => {
  it('shows none on the first list, then one for each new thing', () => {
    hearNotices('a', bills(1), none, '/')
    expect(keys()).toEqual([])
    hearNotices('a', bills(3, 2, 1), none, '/')
    expect(keys()).toEqual(['pay-bills/bill-3', 'pay-bills/bill-2'])
  })
  it('closing one leaves the counter as it is, and it does not come back', () => {
    closeBanner('pay-bills/bill-3')
    hearNotices('a', bills(3, 2, 1), none, '/')
    expect(keys()).toEqual(['pay-bills/bill-2'])
    expect(bubbleOf(bills(3, 2, 1), none)).toBe(3)
  })
  it('takes a banner away once the thing is dealt with', () => {
    hearNotices('a', bills(3, 1), none, '/')
    expect(keys()).toEqual([])
  })
  it('does not bring closed banners back after a list that could not be read', () => {
    hearNotices('a', bills(5, 3, 1), none, '/')
    closeBanner('pay-bills/bill-5')
    hearNotices('a', [], none, '/')
    hearNotices('a', bills(5, 3, 1), none, '/')
    expect(keys()).toEqual([])
  })
  it('never names the patient', () => {
    hearNotices('a', bills(4, 3, 1), none, '/')
    expect(JSON.stringify(bannersNow())).not.toMatch(/Amina|RMC/)
  })
  it('starts again for another person', () => {
    hearNotices('b', bills(4, 3, 1), none, '/')
    expect(keys()).toEqual([])
  })
})
