/*
 * lib/auth/payments.test.ts: who sees Take payment (request 353, 2026-12-22).
 * Anthony: only the Front Desk and the Admin role. Nobody else, even with
 * admin access switched on. The database checks the same; this is the screen.
 */
import { describe, expect, it } from 'vitest'
import { takesPayments } from './roles'

const person = (role: string, can_admin = false, room: string | null = null) => ({
  role,
  can_admin,
  room: room ? { kind: room } : null,
})

describe('takesPayments', () => {
  it('is yes for the Front Desk and the Admin role', () => {
    expect(takesPayments(person('front_desk'))).toBe(true)
    expect(takesPayments(person('admin', true))).toBe(true)
    expect(takesPayments(person('admin', true, 'consultation'))).toBe(true)
  })

  it('is no for everybody else, admin access or not', () => {
    for (const role of ['doctor', 'nurse', 'matron', 'pharmacy', 'laboratory']) {
      expect(takesPayments(person(role))).toBe(false)
      expect(takesPayments(person(role, true))).toBe(false)
    }
  })
})
