/*
 * components/onboarding/InstallGuide.tsx: the animated "how to install"
 * guide, with the written steps beside it.
 *
 * Why: Anthony, 2026-10-30 (requests 102, 104, 107). No website may
 * install itself on an iPhone, an iPad or in Safari on a Mac, so the
 * person does it by hand. The animation follows the real screens he sent
 * from his iPad: the Share button, a menu that starts with people and
 * apps, then Copy, Add to Reading List and Add Bookmark, and you scroll
 * down to reach Add to Home Screen. Then Add, the icon on the home screen,
 * and the app open. Each step rings the spot to tap and points at it with
 * a numbered arrow, and the written steps sit beside it: "the first step,
 * second step, third step."
 *
 * The drawings are made in code, in the shapes of the real screens. Real
 * screenshots can replace them later without changing anything else.
 *
 * Sections:
 *   1. The steps for each device
 *   2. The drawings
 *   3. The guide: plays the steps, with the written list
 *
 * Never: show steps for a device other than the one asked for.
 *
 * Its pieces are in install/ (request 363, 2026-12-23).
 */
'use client'
import { useEffect, useState } from 'react'
import styles from './onboarding.module.css'
import { type Device, GUIDES } from './install/steps'
import { SceneDrawing } from './install/SceneDrawing'

// Kept reachable from here, so nobody who uses them had to change.
export { GUIDES } from './install/steps'

// ===== 3. The guide: plays the steps, with the written list =====
export default function InstallGuide({
  platform,
  withList = false,
}: {
  platform: Device
  withList?: boolean
}) {
  const steps = GUIDES[platform]
  const [at, setAt] = useState(0)
  const [held, setHeld] = useState(false)

  // Move to the next step every 5 seconds, round and round, until the
  // person taps a step: then it stays on that step, so they can read it
  // at their own pace.
  useEffect(() => {
    if (held) return
    const timer = setInterval(() => setAt((now) => (now + 1) % steps.length), 5000)
    return () => clearInterval(timer)
  }, [steps.length, held])

  function show(index: number) {
    setHeld(true)
    setAt(index)
  }

  const step = steps[at]
  return (
    <div className={`${styles.guide} ${withList ? styles.guideWide : ''}`}>
      <div className={styles.guideScene}>
        <svg
          key={at}
          className={styles.scene}
          viewBox="0 0 260 220"
          role="img"
          aria-label={step.words}
        >
          <defs>
            <linearGradient id="rhemaBlue" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#0a2a5e" />
              <stop offset="1" stopColor="#1565c0" />
            </linearGradient>
          </defs>
          <SceneDrawing scene={step.scene} step={at + 1} device={platform} />
        </svg>
        {/* The step in words, right under the picture, so the eye never
            has to leave the animation to know what to do. */}
        <p className={styles.stepWords} key={`w${at}`}>
          <b>
            Step {at + 1} of {steps.length}.
          </b>{' '}
          {step.words}
        </p>
      </div>
      {withList ? (
        <ol className={styles.stepList}>
          {steps.map((s, i) => (
            <li key={s.words}>
              <button
                className={styles.stepItem}
                aria-current={i === at ? 'step' : undefined}
                onClick={() => show(i)}
              >
                <span className={styles.stepNumber}>{i + 1}</span>
                <span>{s.words}</span>
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <div className={styles.dots} role="tablist" aria-label="Steps">
          {steps.map((s, i) => (
            <button
              key={s.words}
              role="tab"
              aria-selected={i === at}
              aria-label={`Step ${i + 1}`}
              className={styles.dot}
              onClick={() => show(i)}
            />
          ))}
        </div>
      )}
    </div>
  )
}
