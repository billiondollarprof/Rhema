/*
 * lib/admin/admin.test.ts: proves the History words for request 296. The
 * device copy says the app did it, and an entry saved with no network
 * shows when it was saved on the device and when it was uploaded.
 */
import { describe, expect, it } from 'vitest'
import { lineWords, type LogRow } from './admin'

// A made up line; each test changes only what it is about.
function line(change: Partial<LogRow>): LogRow {
  return {
    id: 1,
    happened_at: '2026-12-08T09:41:00Z',
    actor_id: null,
    action: 'insert',
    table_name: 'vital_signs',
    record_id: '7',
    patient_id: 12,
    changed_fields: null,
    patient: { patient_number: 'RMC-0012' },
    ...change,
  }
}

describe('lineWords', () => {
  it('says the app downloaded the copy, not the person', () => {
    const words = lineWords(line({ table_name: 'record_openings', action: 'offline_copy' }))
    expect(words).toBe(
      'The app downloaded the record of patient RMC-0012 to their device, so it opens without network',
    )
  })

  it('leaves an entry saved at once as it was', () => {
    expect(lineWords(line({}))).toBe('Added vital signs for patient RMC-0012')
  })

  it('shows the device time and the upload time, on the hospital clock', () => {
    const words = lineWords(line({ saved_on_device_at: '2026-12-08T09:02:00Z' }))
    expect(words).toBe(
      'Added vital signs for patient RMC-0012. No network: saved on the device at 10:02, uploaded at 10:41',
    )
  })

  it('names the day when it was saved on an earlier day', () => {
    const words = lineWords(line({ saved_on_device_at: '2026-12-07T20:15:00Z' }))
    expect(words).toBe(
      'Added vital signs for patient RMC-0012. No network: saved on the device at Mon 7 Dec, 21:15, uploaded at 10:41',
    )
  })
})
