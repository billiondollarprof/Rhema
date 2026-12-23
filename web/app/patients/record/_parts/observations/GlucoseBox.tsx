/*
 * The blood sugar box of the vital signs.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: guess the unit.
 */
'use client'

import lineStyles from '../lines.module.css'
import consultStyles from '../consultation/consultation.module.css'
import { GLUCOSE_UNITS, GLUCOSE_WHEN } from '@/lib/record/vitals'
import { type Glucose, RANGES } from './readings'
import { VitalPick } from './VitalPick'

export function GlucoseBox({
  id,
  glucose,
  onChange,
}: {
  id: string
  glucose: Glucose
  onChange: (next: Glucose) => void
}) {
  return (
    <div className={`${lineStyles.field} ${lineStyles.fieldWide} ${lineStyles.glucoseBox}`}>
      <label htmlFor={id}>Blood glucose</label>
      <div className={consultStyles.segments} role="group" aria-label="Fasting or random">
        {GLUCOSE_WHEN.map(([value, words]) => (
          <button
            key={value}
            type="button"
            aria-pressed={glucose.when === value}
            onClick={() => onChange({ ...glucose, when: value })}
          >
            {words}
          </button>
        ))}
      </div>
      <div className={consultStyles.segments} role="group" aria-label="Glucose unit">
        {GLUCOSE_UNITS.map((unit) => (
          <button
            key={unit}
            type="button"
            aria-pressed={glucose.unit === unit}
            onClick={() => onChange({ ...glucose, unit, value: '' })}
          >
            {unit}
          </button>
        ))}
      </div>
      <VitalPick
        key={glucose.unit}
        id={id}
        range={glucose.unit === 'mmol/L' ? RANGES.glucose_mmol : RANGES.glucose_mg}
        value={glucose.value}
        onChange={(value) => onChange({ ...glucose, value })}
      />
    </div>
  )
}
