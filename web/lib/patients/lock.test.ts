// Tests for lib/patients/lock.ts: when each detail stops being correctable.
import { describe, expect, it } from 'vitest'
import { detailLock } from './lock'

const now = new Date('2026-12-22T12:00:00Z').getTime()
const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString()
const person = { date_of_birth: '1990-01-01', phone: '08031234567' }

describe('detailLock', () => {
  it('is open for an hour after registering, and says until when', () => {
    const lock = detailLock(person, { created_at: ago(59) }, now)
    expect(lock.name).toEqual(new Date(now + 60_000))
    expect(lock.birth).toEqual(lock.name)
    expect(lock.phone).toEqual(lock.name)
  })
  it('is locked from the hour on', () => {
    expect(detailLock(person, { created_at: ago(60) }, now)).toEqual({
      name: null,
      birth: null,
      phone: null,
    })
  })
  it('lets an empty detail be filled in, however late', () => {
    const lock = detailLock({ date_of_birth: null, phone: null }, { created_at: ago(9999) }, now)
    expect(lock).toEqual({ name: null, birth: 'empty', phone: 'empty' })
  })
  it('gives a named baby and a late date of birth their own hour', () => {
    const times = { created_at: ago(9999), name_saved_at: ago(10), birth_saved_at: ago(20) }
    const lock = detailLock(person, times, now)
    expect(lock.name).toEqual(new Date(now + 50 * 60_000))
    expect(lock.birth).toEqual(new Date(now + 40 * 60_000))
    expect(lock.phone).toBeNull()
  })
})
