import { describe, expect, it } from 'vitest'
import { maintenanceWords, type MaintenanceWindow } from './maintenance'

const WINDOW: MaintenanceWindow = {
  announce: '2026-12-15T12:00:00+01:00',
  starts: '2026-12-15T21:00:00+01:00',
  ends: '2026-12-15T21:45:00+01:00',
  note: 'You may be asked for your PIN once.',
}

describe('maintenanceWords (Anthony, 2026-12-15)', () => {
  it('says nothing before the notice is due', () => {
    expect(maintenanceWords(new Date('2026-12-15T11:59:00+01:00'), [WINDOW])).toBeNull()
  })
  it('warns ahead, with the time in West African time', () => {
    expect(maintenanceWords(new Date('2026-12-15T17:00:00+01:00'), [WINDOW])).toBe(
      'Short maintenance tonight at 9 pm, for a few minutes. If a screen stops, refresh it.',
    )
  })
  it('says it is happening now, with the note', () => {
    expect(maintenanceWords(new Date('2026-12-15T21:10:00+01:00'), [WINDOW])).toBe(
      'Maintenance now, for a few minutes. If a screen stops, refresh it. You may be asked for your PIN once.',
    )
  })
  it('disappears when the window ends', () => {
    expect(maintenanceWords(new Date('2026-12-15T21:45:00+01:00'), [WINDOW])).toBeNull()
    expect(maintenanceWords(new Date('2026-12-16T09:00:00+01:00'), [WINDOW])).toBeNull()
  })
  it('shows minutes when the start is not on the hour', () => {
    const half = {
      ...WINDOW,
      starts: '2026-12-15T21:30:00+01:00',
      ends: '2026-12-15T22:00:00+01:00',
    }
    expect(maintenanceWords(new Date('2026-12-15T18:00:00+01:00'), [half])).toContain('9:30 pm')
  })
})
