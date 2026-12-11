// sentBoxes.test.ts: the boxes already sent, read back (request 309c).
import { describe, expect, it } from 'vitest'
import { composeResult, findLabTest, type LabTest } from './catalogue'
import { boxesLeft, sentBoxes } from './sentBoxes'

const fbc = findLabTest('Full Blood Count (FBC)') as LabTest

describe('sentBoxes', () => {
  it('reads back what composeResult wrote', () => {
    const text = composeResult(fbc, { PCV: '35', WBC: '6.2' }, 'Sample slightly clotted')
    expect(sentBoxes(fbc, [text])).toEqual({ PCV: '35', WBC: '6.2' })
  })
  it('joins several sends of the same test', () => {
    const first = composeResult(fbc, { PCV: '35' }, '')
    const second = composeResult(fbc, { HB: '12' }, '')
    expect(sentBoxes(fbc, [first, second])).toEqual({ PCV: '35', HB: '12' })
  })
  it('a box whose name only starts the same is not that box', () => {
    expect(sentBoxes(fbc, ['MCHC: 33 g/dl (normal 32 to 36)'])).toEqual({ MCHC: '33' })
  })
  it('a pick keeps its words', () => {
    const anc = findLabTest('Antenatal Screening (ANC)') as LabTest
    const text = composeResult(anc, { 'Blood group': 'O+' }, '')
    expect(sentBoxes(anc, [text])).toEqual({ 'Blood group': 'O+' })
  })
  it('nothing sent, nothing found', () => {
    expect(sentBoxes(fbc, ['See the attached file.'])).toEqual({})
  })
})

describe('boxesLeft', () => {
  it('the boxes neither sent nor filled now', () => {
    const left = boxesLeft(fbc, { PCV: '35' }, { WBC: '6' })
    expect(left).not.toContain('PCV')
    expect(left).not.toContain('WBC')
    expect(left).toContain('HB')
    expect(left.length).toBe(fbc.fields.length - 2)
  })
})
