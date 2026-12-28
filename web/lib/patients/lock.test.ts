// Tests for lib/patients/lock.ts: which boxes Edit patient still shows.
import { describe, expect, it } from 'vitest'
import { detailLock } from './lock'

const now = new Date('2026-12-22T12:00:00Z').getTime()
const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString()
const person = {
  date_of_birth: '1990-01-01',
  sex: 'female',
  phone: '08031234567',
  created_at: ago(9999),
}

describe('detailLock', () => {
  it('keeps the name, date of birth and sex open while an edit is left', () => {
    expect(detailLock(person, 1, false, now)).toMatchObject({ name: true, birth: true, sex: true })
  })
  it('locks all three after the second edit', () => {
    expect(detailLock(person, 0, false, now)).toMatchObject({
      name: false,
      birth: false,
      sex: false,
    })
  })
  it('lets an empty detail be filled in, whatever is left', () => {
    const paper = { ...person, date_of_birth: null, sex: null, phone: null }
    expect(detailLock(paper, 0, false, now)).toMatchObject({
      name: false,
      birth: true,
      sex: true,
      phone: 'empty',
    })
  })
  it('keeps a baby waiting for Add name out of the name box', () => {
    expect(detailLock(person, 2, true, now)).toMatchObject({ name: false, birth: true })
  })
  it('keeps the phone number open for an hour after registering', () => {
    const fresh = (minutes: number) =>
      detailLock({ ...person, created_at: ago(minutes) }, 2, false, now).phone
    expect(fresh(59)).toEqual(new Date(now + 60_000))
    expect(fresh(60)).toBeNull()
  })
})
