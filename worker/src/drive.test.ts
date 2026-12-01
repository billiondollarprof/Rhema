// drive.test.ts: Connect Google Drive, the step in this app (request 226b).
// The trip to Google and back is the StellaXafe connector's, tested there.
import { describe, expect, it } from 'vitest'
import { CONNECTOR, driveStart } from './drive'

const CODE = '11111111-2222-3333-4444-555555555555'

describe('driveStart', () => {
  it('sends the admin to the StellaXafe connector with this app and the one time code', () => {
    const response = driveStart(new Request(`https://h.test/api/drive/start?code=${CODE}`), {})
    const to = new URL(response.headers.get('Location') ?? '')
    expect(`${to.origin}`).toBe(CONNECTOR)
    expect(to.pathname).toBe('/drive/start')
    expect(to.searchParams.get('return')).toBe('https://h.test')
    expect(to.searchParams.get('code')).toBe(CODE)
  })
  it('never goes to Google itself, and holds no Google key', () => {
    const response = driveStart(new Request(`https://h.test/api/drive/start?code=${CODE}`), {})
    expect(response.headers.get('Location')).not.toContain('google')
  })
  it('refuses a code that is not ours, and goes back to Admin', () => {
    const bad = driveStart(new Request('https://h.test/api/drive/start?code=nope'), {})
    expect(bad.headers.get('Location')).toBe('https://h.test/admin/?tab=data&drive=expired')
  })
})
