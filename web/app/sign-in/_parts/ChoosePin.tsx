/*
 * Sign in: choose the PIN for this device.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: keep or show a PIN.
 */
'use client'

import { useEffect, useState } from 'react'
import CodeBoxes from '@/components/auth/CodeBoxes'
import styles from '@/components/auth/Auth.module.css'
import { PIN_LENGTH } from '@/lib/auth/config'
import { useAuth } from '@/lib/auth/session'
import { LEGAL_VERSION } from '@/components/legal/PrivacyText'
import { type Agreement, Shell } from './Shell'

export function ChoosePin() {
  const auth = useAuth()
  const [first, setFirst] = useState('')
  const [again, setAgain] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [agreement, setAgreement] = useState<Agreement>('checking')
  const [ticked, setTicked] = useState(false)

  // Has this person already agreed to these words?
  const client = auth.client
  const personId = auth.account?.id
  useEffect(() => {
    if (!client || !personId) return
    let stillHere = true
    client
      .from('staff')
      .select('terms_version')
      .eq('id', personId)
      .maybeSingle()
      .then(({ data }) => {
        if (!stillHere) return
        setAgreement(data?.terms_version === LEGAL_VERSION ? 'done' : 'needed')
      })
    return () => {
      stillHere = false
    }
  }, [client, personId])
  const mustTick = agreement !== 'done'

  // The first 4 digits are in: carry on, unless the box still needs a tick.
  function firstDone() {
    if (mustTick && !ticked) {
      setError('Tick the box below to agree, then carry on.')
      return
    }
    setError(null)
    setConfirming(true)
  }

  function tick(on: boolean) {
    setTicked(on)
    if (on && first.length === PIN_LENGTH && !confirming) {
      setError(null)
      setConfirming(true)
    }
  }

  async function save(repeated: string) {
    if (repeated !== first) {
      setError('The two PINs were different. Choose your PIN again.')
      setFirst('')
      setAgain('')
      setConfirming(false)
      return
    }
    if (mustTick) {
      const { data, error: failed } = (await auth.client?.rpc('agree_to_terms', {
        terms: LEGAL_VERSION,
      })) ?? { data: null, error: true }
      if (failed || data !== true) {
        setError('Your agreement could not be saved. Check the internet and try again.')
        setAgain('')
        return
      }
      setAgreement('done')
    }
    const problem = await auth.setPin(repeated)
    if (problem) setError(problem)
  }

  return (
    <Shell
      title={confirming ? 'Type it again' : 'Choose your PIN'}
      lead={
        confirming
          ? 'Type the same 4 digits once more.'
          : 'You will use these 4 digits to unlock the screen and to switch to your name at a shared desk.'
      }
    >
      {confirming ? (
        <CodeBoxes
          key="again"
          length={PIN_LENGTH}
          value={again}
          onChange={setAgain}
          onComplete={save}
          secret
          label="Type your PIN again"
          autoFocus
        />
      ) : (
        <CodeBoxes
          key="first"
          length={PIN_LENGTH}
          value={first}
          onChange={setFirst}
          onComplete={firstDone}
          secret
          label="Choose your PIN"
          autoFocus
        />
      )}
      {error ? <p className={styles.error}>{error}</p> : null}
      <p className={styles.note}>
        Do not share your PIN. Everything done under it carries your name.
      </p>
      {mustTick && !confirming ? (
        <label className={styles.agree}>
          <input
            type="checkbox"
            checked={ticked}
            disabled={agreement === 'checking'}
            onChange={(event) => tick(event.target.checked)}
          />
          <span>
            I have read the{' '}
            <a href="/terms/" target="_blank" rel="noopener">
              Terms of Use
            </a>{' '}
            and the{' '}
            <a href="/privacy/" target="_blank" rel="noopener">
              Privacy Policy
            </a>
            . I will keep patient information confidential and use it only for patient care.
          </span>
        </label>
      ) : null}
    </Shell>
  )
}
