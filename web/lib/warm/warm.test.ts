import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { StaffMember } from '@/lib/auth/session'
import { runWarmers, WARMERS } from './warm'

const client = {} as SupabaseClient
const person = (part: Partial<StaffMember>) =>
  ({ id: 'someone', role: 'nurse', can_admin: false, ...part }) as StaffMember
const namesFor = (staff: StaffMember) =>
  WARMERS.filter((one) => one.forWhom(staff)).map((one) => one.name)

describe('loading ahead', () => {
  it('one that fails never stops the next', async () => {
    const last = vi.fn(async () => {})
    await runWarmers(
      client,
      person({}),
      [
        {
          name: 'broken',
          forWhom: () => true,
          load: async () => {
            throw new Error('no network')
          },
        },
        { name: 'last', forWhom: () => true, load: last },
      ],
      0,
    )
    expect(last).toHaveBeenCalledOnce()
  })

  it('loads nothing for somebody it is not for', async () => {
    const load = vi.fn(async () => {})
    await runWarmers(client, person({}), [{ name: 'x', forWhom: () => false, load }], 0)
    expect(load).not.toHaveBeenCalled()
  })

  it('a plain nurse gets no admin, website or debts', () => {
    const names = namesFor(person({}))
    expect(names).toContain('messages')
    for (const name of ['admin', 'website', 'debts']) expect(names).not.toContain(name)
  })

  it('an admin gets the Admin Office, the website and the debts', () => {
    const names = namesFor(person({ role: 'admin', can_admin: true }))
    expect(names).toEqual(expect.arrayContaining(['admin', 'website', 'debts', 'history']))
  })

  // Reading these is written in the activity log, so they are only read when
  // a person opens them.
  it('never loads a medical record ahead', () => {
    expect(WARMERS.map((one) => one.name).join(' ')).not.toMatch(/record|bill|statement/)
  })
})
