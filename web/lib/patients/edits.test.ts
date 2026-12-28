// Tests for lib/patients/edits.ts: what counts as an edit, and its words.
import { describe, expect, it } from 'vitest'
import { changedKeys, changedLines, editsLeft, type DetailsLog } from './edits'

const ada = { full_name: 'Ada Obi', date_of_birth: '1990-05-12', sex: 'female' }

describe('changedKeys', () => {
  it('finds only what changed', () => {
    expect(changedKeys(ada, ada)).toEqual([])
    expect(changedKeys(ada, { ...ada, full_name: 'Ada Okafor', sex: 'male' })).toEqual([
      'full_name',
      'sex',
    ])
  })
  it('does not count extra spaces in the name', () => {
    expect(changedKeys({ ...ada, full_name: 'Ada  Obi ' }, ada)).toEqual([])
  })
  it('does not count an empty detail being filled in', () => {
    expect(changedKeys({ ...ada, date_of_birth: null, sex: null }, ada)).toEqual([])
  })
})

describe('changedLines', () => {
  it('says how it was and how it is now', () => {
    expect(
      changedLines(
        { date_of_birth: '1990-05-12', sex: 'female' },
        { date_of_birth: '1991-02-03', sex: 'male' },
      ),
    ).toEqual([
      { label: 'Date of birth', was: '12/05/1990', became: '03/02/1991' },
      { label: 'Sex', was: 'Female', became: 'Male' },
    ])
  })
})

describe('editsLeft', () => {
  it('counts down from 2 and never below 0', () => {
    const log = (n: number) => ({ edits: Array(n).fill({}) }) as unknown as DetailsLog
    expect([0, 1, 2, 3].map((n) => editsLeft(log(n)))).toEqual([2, 1, 0, 0])
  })
})
